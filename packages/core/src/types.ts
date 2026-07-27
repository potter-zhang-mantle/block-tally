export type TxnKind = 'expense' | 'income' | 'transfer'
export type CategoryKind = 'expense' | 'income'
export type TxnSource = 'manual' | 'ai_text' | 'ai_voice' | 'csv_import' | 'chain'
export type TxnStatus = 'pending' | 'confirmed'

export interface MoneyAmount {
  amountMinor: number
  currency: string
}

export interface LedgerTxn {
  id: string
  kind: TxnKind
  accountId: string
  categoryId: string | null
  amountMinor: number
  currency: string
  baseAmountMinor: number
  baseCurrency: string
  occurredAt: number
  status: TxnStatus
  deletedAt?: number | null
}

export interface BudgetRow {
  id: string
  categoryId: string | null
  amountMinor: number
  startDay: number
}

export interface CategorySeed {
  slug: string
  nameZh: string
  nameEn: string
  kind: CategoryKind
  sortOrder: number
  icon: string
}
