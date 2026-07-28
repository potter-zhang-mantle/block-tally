#!/usr/bin/env node
/**
 * CN artifact symbol guard (ADR-004 §4, TRD-15 §5).
 *
 *   node scripts/scan-bundle.mjs --dir dist --edition cn
 *   node scripts/scan-bundle.mjs --dir dist --edition global
 *
 * `cn`     — fails when any blacklisted chain symbol appears. This is the
 *            evidence that the CN build carries no chain code, which is what
 *            过审 and 合规 need to be able to see.
 * `global` — the reverse smoke test: fails when the markers are *absent*,
 *            catching a silently stub-ified Global build. Without it, a broken
 *            resolver would make both editions pass the CN scan.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

/** Scanned as text. `.map` is excluded — see `SOURCEMAP_NOTE`. */
const SCANNED_EXTENSIONS = new Set(['.js', '.hbc', '.json', '.html', '.txt', '.css'])

const SOURCEMAP_NOTE =
  'Source maps are not scanned: they embed original sources by design. Do not ship them to stores.'

/**
 * Each entry is checked against the whole artifact. `label` is what a reviewer
 * sees, so it says why the symbol matters rather than repeating the regex.
 */
const BLACKLIST = [
  { label: 'viem（链上 RPC 库）', pattern: /\bviem\b/ },
  { label: 'wagmi', pattern: /\bwagmi\b/ },
  { label: 'walletconnect', pattern: /walletconnect/i },
  { label: 'zerion（链上索引服务）', pattern: /\bzerion\b/i },
  { label: 'alchemy（链上索引服务）', pattern: /\balchemy\b/i },
  { label: 'eth_call', pattern: /eth_call/ },
  { label: 'eth_getLogs', pattern: /eth_getLogs/ },
  { label: 'eth_getBalance', pattern: /eth_getBalance/ },
  {
    // `-stub` and `-api` are the two packages a CN build is allowed to contain.
    label: '@blocktally/chain 包名残留（stub 替换未生效）',
    pattern: /blocktally\/chain(?!-stub|-api)/,
  },
  { label: '裸合约地址常量', pattern: /\b0x[a-fA-F0-9]{40}\b/ },
]

/**
 * Symbols a Global build must contain. If these vanish, the resolver is
 * substituting the stub everywhere and the split has silently collapsed.
 */
const GLOBAL_MARKERS = [
  { label: 'eth_getLogs（chain 包已打包）', pattern: /eth_getLogs/ },
]

function parseArgs(argv) {
  const args = { dir: null, edition: null, allowlist: null }
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i]
    if (key === '--dir') args.dir = argv[++i]
    else if (key === '--edition') args.edition = argv[++i]
    else if (key === '--allowlist') args.allowlist = argv[++i]
  }
  return args
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

/** Line and column of the first hit, so a reviewer can open the file there. */
function locate(text, index) {
  const before = text.slice(0, index)
  const line = before.split('\n').length
  const column = index - before.lastIndexOf('\n')
  return { line, column }
}

function excerpt(text, index, length) {
  const start = Math.max(0, index - 40)
  const end = Math.min(text.length, index + length + 40)
  return text.slice(start, end).replace(/\s+/g, ' ')
}

function loadAllowlist(path) {
  if (!path) return []
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'))
    return Array.isArray(parsed.allow) ? parsed.allow : []
  } catch (error) {
    console.error(`无法读取豁免文件 ${path}：${error.message}`)
    process.exit(2)
  }
}

function isAllowed(allowlist, file, label) {
  return allowlist.some((rule) => rule.file === file && rule.label === label)
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.dir || !['cn', 'global'].includes(args.edition)) {
    console.error('用法: node scripts/scan-bundle.mjs --dir <产物目录> --edition <cn|global>')
    process.exit(2)
  }

  let files
  try {
    files = walk(args.dir).filter((file) => SCANNED_EXTENSIONS.has(extname(file)))
  } catch (error) {
    console.error(`读不到产物目录 ${args.dir}：${error.message}`)
    process.exit(2)
  }

  if (files.length === 0) {
    console.error(`${args.dir} 里没有可扫描的文件——构建可能失败了`)
    process.exit(2)
  }

  const allowlist = loadAllowlist(args.allowlist)
  console.log(`扫描 ${files.length} 个文件（${args.edition} 版）`)
  console.log(SOURCEMAP_NOTE)

  const hits = []
  const markersSeen = new Set()

  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const shortPath = relative(process.cwd(), file)

    if (args.edition === 'cn') {
      for (const rule of BLACKLIST) {
        const match = rule.pattern.exec(text)
        if (!match) continue
        if (isAllowed(allowlist, shortPath, rule.label)) {
          console.log(`  豁免：${shortPath} — ${rule.label}`)
          continue
        }
        const { line, column } = locate(text, match.index)
        hits.push({
          file: shortPath,
          label: rule.label,
          line,
          column,
          excerpt: excerpt(text, match.index, match[0].length),
        })
      }
    } else {
      for (const marker of GLOBAL_MARKERS)
        if (marker.pattern.test(text)) markersSeen.add(marker.label)
    }
  }

  if (args.edition === 'cn') {
    if (hits.length === 0) {
      console.log('✅ CN 产物干净：黑名单零命中')
      return
    }
    console.error(`\n❌ CN 产物命中 ${hits.length} 处链上符号：\n`)
    for (const hit of hits)
      console.error(`  ${hit.file}:${hit.line}:${hit.column}\n    ${hit.label}\n    …${hit.excerpt}…\n`)
    console.error('剥离机制未生效，或有链上代码被直接引入。误伤请走豁免文件 + reviewer 双人确认。')
    process.exit(1)
  }

  const missing = GLOBAL_MARKERS.filter((marker) => !markersSeen.has(marker.label))
  if (missing.length > 0) {
    console.error('\n❌ Global 产物缺少链上标记，chain 包可能被静默 stub 化：')
    for (const marker of missing) console.error(`  - ${marker.label}`)
    process.exit(1)
  }
  console.log('✅ Global 产物含链上标记，chain 包确实被打包')
}

main()
