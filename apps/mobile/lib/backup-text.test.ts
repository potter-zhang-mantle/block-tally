import { describe, expect, it } from 'vitest'
import { describeBackup, parseBackupText } from './backup-text'

const VALID = JSON.stringify({
  schema_version: 1,
  exported_at: '2026-07-27T10:00:00.000Z',
  accounts: [],
  categories: [],
  transactions: [],
  budgets: [],
})

describe('parseBackupText', () => {
  it('accepts a valid export', () => {
    expect(parseBackupText(VALID).ok).toBe(true)
  })

  it('tolerates surrounding whitespace', () => {
    expect(parseBackupText(`\n  ${VALID}\n`).ok).toBe(true)
  })

  it('reports an empty file plainly', () => {
    const result = parseBackupText('   ')

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toEqual(['文件是空的'])
  })

  it('recognises a CSV export picked by mistake', () => {
    // Both exports sit next to each other in the share sheet, so this is the
    // most likely wrong pick — name it instead of leaking a parser error.
    const result = parseBackupText('# blocktally export v1\nid,kind,amount\n')

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0]).toMatch(/CSV/)
  })

  it('reports a truncated file as damaged, not as a parser stack trace', () => {
    const result = parseBackupText('{"schema_version":1,"accounts":[')

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0]).toMatch(/损坏/)
    expect(result.errors[0]).not.toMatch(/JSON\.parse|Unexpected token/)
  })

  it('passes structural problems through from the validator', () => {
    const result = parseBackupText(JSON.stringify({ schema_version: 99 }))

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors[0]).toMatch(/不支持的备份版本 99/)
  })
})

describe('describeBackup', () => {
  const backup = {
    accounts: [1, 2],
    categories: [1, 2, 3],
    transactions: [1, 2, 3, 4],
    budgets: [1],
    exported_at: '2026-07-27T10:00:00.000Z',
  }

  it('summarises what will be restored', () => {
    const text = describeBackup(backup)

    expect(text).toContain('4 笔账目')
    expect(text).toContain('2 个账户')
    expect(text).toContain('3 个分类')
    expect(text).toContain('1 个预算')
  })

  it('leads with the export date', () => {
    expect(describeBackup(backup)).toContain('2026年7月27日 导出')
  })

  it('omits the date line when the stamp is unreadable', () => {
    const text = describeBackup({ ...backup, exported_at: 'not-a-date' })

    expect(text).not.toContain('导出')
    expect(text).toContain('4 笔账目')
  })

  it('handles an empty backup', () => {
    const text = describeBackup({
      accounts: [],
      categories: [],
      transactions: [],
      budgets: [],
      exported_at: '2026-07-27T10:00:00.000Z',
    })

    expect(text).toContain('0 笔账目')
  })
})
