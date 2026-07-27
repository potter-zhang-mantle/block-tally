import type { LedgerTxn } from '@blocktally/core'

/**
 * Shape shared by every `txn` row the repository returns. Declared structurally
 * so screens do not have to import drizzle's inferred types.
 */
export interface TxnRowData {
  id: string
  kind: string
  accountId: string
  categoryId: string | null
  amountMinor: number
  currency: string
  baseAmountMinor: number
  baseCurrency: string
  occurredAt: number
  status: string
  deletedAt: number | null
}

/** Narrows the persisted string columns to the domain unions. */
export function toLedgerTxn(row: TxnRowData): LedgerTxn {
  return {
    id: row.id,
    kind: row.kind as LedgerTxn['kind'],
    accountId: row.accountId,
    categoryId: row.categoryId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    baseAmountMinor: row.baseAmountMinor,
    baseCurrency: row.baseCurrency,
    occurredAt: row.occurredAt,
    status: row.status as LedgerTxn['status'],
    deletedAt: row.deletedAt,
  }
}

export function toLedgerTxns(rows: readonly TxnRowData[]): LedgerTxn[] {
  return rows.map(toLedgerTxn)
}
