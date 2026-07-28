/**
 * Backup validation for JSON restore (TRD-01 §5).
 *
 * A restore file is untrusted input: it may be hand-edited, truncated, or
 * produced by a newer build. Everything is checked before a single row is
 * written, and failures name the offending path so the UI can say what is
 * wrong instead of「导入失败」.
 *
 * Hand-rolled rather than schema-library-based because `@blocktally/core` is
 * a zero-dependency package (TRD-00 §4).
 */

export const BACKUP_SCHEMA_VERSION = 1

export interface BackupAccount {
  id: string
  name: string
  type: string
  currency: string
  icon: string | null
  sortOrder: number
  archivedAt: number | null
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface BackupCategory {
  id: string
  parentId: string | null
  name: string
  kind: string
  slug: string
  icon: string | null
  isSystem: number
  hiddenAt: number | null
  sortOrder: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface BackupTxn {
  id: string
  kind: string
  accountId: string
  categoryId: string | null
  amountMinor: number
  currency: string
  baseAmountMinor: number
  baseCurrency: string
  fxRate: string | null
  occurredAt: number
  merchant: string | null
  note: string | null
  source: string
  status: string
  confidence: number | null
  importBatchId: string | null
  chainActivityId: string | null
  fingerprint: string | null
  linkGroupId: string | null
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface BackupBudget {
  id: string
  categoryId: string | null
  periodType: string
  amountMinor: number
  startDay: number
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export interface LedgerBackup {
  schema_version: number
  exported_at: string
  accounts: BackupAccount[]
  categories: BackupCategory[]
  transactions: BackupTxn[]
  budgets: BackupBudget[]
}

export type BackupParseResult =
  | { ok: true; backup: LedgerBackup }
  | { ok: false; errors: string[] }

const TXN_KINDS = new Set(['expense', 'income', 'transfer'])
const CATEGORY_KINDS = new Set(['expense', 'income'])
const MIN_START_DAY = 1
const MAX_START_DAY = 28

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Collects errors instead of throwing, so one bad file reports every problem. */
class Checker {
  readonly errors: string[] = []

  constructor(private readonly limit = 20) {}

  fail(path: string, message: string): void {
    if (this.errors.length < this.limit) this.errors.push(`${path}: ${message}`)
  }

  str(row: Record<string, unknown>, key: string, path: string): string {
    const value = row[key]
    if (typeof value !== 'string' || value.length === 0) {
      this.fail(`${path}.${key}`, '必须是非空字符串')
      return ''
    }
    return value
  }

  nullableStr(row: Record<string, unknown>, key: string, path: string): string | null {
    const value = row[key]
    if (value === undefined || value === null) return null
    if (typeof value !== 'string') {
      this.fail(`${path}.${key}`, '必须是字符串或 null')
      return null
    }
    return value
  }

  int(row: Record<string, unknown>, key: string, path: string): number {
    const value = row[key]
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      this.fail(`${path}.${key}`, '必须是整数')
      return 0
    }
    return value
  }

  nullableInt(row: Record<string, unknown>, key: string, path: string): number | null {
    const value = row[key]
    if (value === undefined || value === null) return null
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      this.fail(`${path}.${key}`, '必须是整数或 null')
      return null
    }
    return value
  }

  nullableNum(row: Record<string, unknown>, key: string, path: string): number | null {
    const value = row[key]
    if (value === undefined || value === null) return null
    if (typeof value !== 'number' || Number.isNaN(value)) {
      this.fail(`${path}.${key}`, '必须是数字或 null')
      return null
    }
    return value
  }

  rows(source: Record<string, unknown>, key: string): Record<string, unknown>[] {
    const value = source[key]
    if (value === undefined) {
      this.fail(key, '缺少该字段')
      return []
    }
    if (!Array.isArray(value)) {
      this.fail(key, '必须是数组')
      return []
    }
    return value.filter((row, index) => {
      if (isRecord(row)) return true
      this.fail(`${key}[${index}]`, '必须是对象')
      return false
    }) as Record<string, unknown>[]
  }
}

function parseAccount(c: Checker, row: Record<string, unknown>, path: string): BackupAccount {
  return {
    id: c.str(row, 'id', path),
    name: c.str(row, 'name', path),
    type: c.str(row, 'type', path),
    currency: c.str(row, 'currency', path),
    icon: c.nullableStr(row, 'icon', path),
    sortOrder: c.nullableInt(row, 'sortOrder', path) ?? 0,
    archivedAt: c.nullableInt(row, 'archivedAt', path),
    createdAt: c.int(row, 'createdAt', path),
    updatedAt: c.int(row, 'updatedAt', path),
    deletedAt: c.nullableInt(row, 'deletedAt', path),
  }
}

function parseCategory(c: Checker, row: Record<string, unknown>, path: string): BackupCategory {
  const kind = c.str(row, 'kind', path)
  if (kind && !CATEGORY_KINDS.has(kind)) c.fail(`${path}.kind`, `未知分类类型「${kind}」`)

  return {
    id: c.str(row, 'id', path),
    parentId: c.nullableStr(row, 'parentId', path),
    name: c.str(row, 'name', path),
    kind,
    slug: c.str(row, 'slug', path),
    icon: c.nullableStr(row, 'icon', path),
    isSystem: c.nullableInt(row, 'isSystem', path) ?? 0,
    hiddenAt: c.nullableInt(row, 'hiddenAt', path),
    sortOrder: c.nullableInt(row, 'sortOrder', path) ?? 0,
    createdAt: c.int(row, 'createdAt', path),
    updatedAt: c.int(row, 'updatedAt', path),
    deletedAt: c.nullableInt(row, 'deletedAt', path),
  }
}

function parseTxn(c: Checker, row: Record<string, unknown>, path: string): BackupTxn {
  const kind = c.str(row, 'kind', path)
  if (kind && !TXN_KINDS.has(kind)) c.fail(`${path}.kind`, `未知账目类型「${kind}」`)

  const amountMinor = c.int(row, 'amountMinor', path)
  if (amountMinor <= 0) c.fail(`${path}.amountMinor`, '金额必须为正')

  return {
    id: c.str(row, 'id', path),
    kind,
    accountId: c.str(row, 'accountId', path),
    categoryId: c.nullableStr(row, 'categoryId', path),
    amountMinor,
    currency: c.str(row, 'currency', path),
    baseAmountMinor: c.int(row, 'baseAmountMinor', path),
    baseCurrency: c.str(row, 'baseCurrency', path),
    fxRate: c.nullableStr(row, 'fxRate', path),
    occurredAt: c.int(row, 'occurredAt', path),
    merchant: c.nullableStr(row, 'merchant', path),
    note: c.nullableStr(row, 'note', path),
    source: c.str(row, 'source', path),
    status: c.str(row, 'status', path),
    confidence: c.nullableNum(row, 'confidence', path),
    importBatchId: c.nullableStr(row, 'importBatchId', path),
    chainActivityId: c.nullableStr(row, 'chainActivityId', path),
    fingerprint: c.nullableStr(row, 'fingerprint', path),
    linkGroupId: c.nullableStr(row, 'linkGroupId', path),
    createdAt: c.int(row, 'createdAt', path),
    updatedAt: c.int(row, 'updatedAt', path),
    deletedAt: c.nullableInt(row, 'deletedAt', path),
  }
}

function parseBudget(c: Checker, row: Record<string, unknown>, path: string): BackupBudget {
  const startDay = c.nullableInt(row, 'startDay', path) ?? 1
  if (startDay < MIN_START_DAY || startDay > MAX_START_DAY)
    c.fail(`${path}.startDay`, `必须在 ${MIN_START_DAY}–${MAX_START_DAY} 之间`)

  const amountMinor = c.int(row, 'amountMinor', path)
  if (amountMinor <= 0) c.fail(`${path}.amountMinor`, '预算金额必须为正')

  return {
    id: c.str(row, 'id', path),
    categoryId: c.nullableStr(row, 'categoryId', path),
    periodType: c.nullableStr(row, 'periodType', path) ?? 'month',
    amountMinor,
    startDay,
    createdAt: c.int(row, 'createdAt', path),
    updatedAt: c.int(row, 'updatedAt', path),
    deletedAt: c.nullableInt(row, 'deletedAt', path),
  }
}

/** Duplicate ids would silently collapse rows on insert (PRIMARY KEY). */
function checkUniqueIds(c: Checker, ids: string[], label: string): void {
  const seen = new Set<string>()
  for (const id of ids) {
    if (id && seen.has(id)) c.fail(label, `id 重复：${id}`)
    seen.add(id)
  }
}

/**
 * Validates a parsed JSON value as a restorable backup.
 *
 * Referential integrity is enforced here rather than by SQLite: the Phase 0
 * schema has no FK constraints, so an orphaned `accountId` would restore
 * cleanly and then render as a transaction belonging to no account.
 */
export function parseBackup(input: unknown): BackupParseResult {
  const c = new Checker()

  if (!isRecord(input)) return { ok: false, errors: ['文件内容不是一个 JSON 对象'] }

  const version = input.schema_version
  if (version !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        typeof version === 'number'
          ? `不支持的备份版本 ${version}（本版本支持 ${BACKUP_SCHEMA_VERSION}）`
          : 'schema_version: 缺少该字段或不是数字',
      ],
    }
  }

  const accounts = c.rows(input, 'accounts').map((row, i) => parseAccount(c, row, `accounts[${i}]`))
  const categories = c
    .rows(input, 'categories')
    .map((row, i) => parseCategory(c, row, `categories[${i}]`))
  const transactions = c
    .rows(input, 'transactions')
    .map((row, i) => parseTxn(c, row, `transactions[${i}]`))
  const budgets = c.rows(input, 'budgets').map((row, i) => parseBudget(c, row, `budgets[${i}]`))

  checkUniqueIds(c, accounts.map((row) => row.id), 'accounts')
  checkUniqueIds(c, categories.map((row) => row.id), 'categories')
  checkUniqueIds(c, transactions.map((row) => row.id), 'transactions')
  checkUniqueIds(c, budgets.map((row) => row.id), 'budgets')

  const accountIds = new Set(accounts.map((row) => row.id))
  const categoryIds = new Set(categories.map((row) => row.id))

  transactions.forEach((row, i) => {
    if (row.accountId && !accountIds.has(row.accountId))
      c.fail(`transactions[${i}].accountId`, `找不到对应账户 ${row.accountId}`)
    if (row.categoryId && !categoryIds.has(row.categoryId))
      c.fail(`transactions[${i}].categoryId`, `找不到对应分类 ${row.categoryId}`)
  })

  budgets.forEach((row, i) => {
    if (row.categoryId && !categoryIds.has(row.categoryId))
      c.fail(`budgets[${i}].categoryId`, `找不到对应分类 ${row.categoryId}`)
  })

  const slugs = categories.map((row) => row.slug).filter(Boolean)
  if (new Set(slugs).size !== slugs.length) c.fail('categories', 'slug 重复')

  if (c.errors.length > 0) return { ok: false, errors: c.errors }

  return {
    ok: true,
    backup: {
      schema_version: BACKUP_SCHEMA_VERSION,
      exported_at: typeof input.exported_at === 'string' ? input.exported_at : '',
      accounts,
      categories,
      transactions,
      budgets,
    },
  }
}
