import { EmptyState, TxnDayHeader, TxnRow, txnBadges } from '@/components/ui'
import { dayLabel, timeLabel } from '@/lib/format'
import type { TxnRowData } from '@/lib/txn'
import { space } from '@/lib/theme'
import { groupTxnsByDay, type TxnKind, type TxnSource, type TxnStatus } from '@blocktally/core'
import { Fragment } from 'react'
import { StyleSheet, View } from 'react-native'

/** A ledger row plus the presentation-only columns the list needs. */
export interface DisplayTxn extends TxnRowData {
  source: string
  merchant: string | null
  note: string | null
}

export interface TxnListProps {
  rows: readonly DisplayTxn[]
  /** Category id → display name. Rows without a category read as 未分类. */
  categoryNames: ReadonlyMap<string, string>
  /** Account id → display name, shown in the metadata line. */
  accountNames: ReadonlyMap<string, string>
  onSelect: (id: string) => void
  emptyTitle?: string
  emptyHint?: string
}

const UNCATEGORISED = '未分类'

/** §06 screen 02 — the day-grouped ledger list. */
export function TxnList({
  rows,
  categoryNames,
  accountNames,
  onSelect,
  emptyTitle = '还没有账目',
  emptyHint = '点下面中间那个键，3 秒记一笔。',
}: TxnListProps) {
  if (rows.length === 0) return <EmptyState title={emptyTitle} hint={emptyHint} />

  const groups = groupTxnsByDay(
    rows.map((row) => ({ ...row, kind: row.kind as TxnKind })),
  )

  return (
    <View style={styles.list}>
      {groups.map((group) => (
        <Fragment key={group.dayKey}>
          <TxnDayHeader label={dayLabel(group.startMs)} netMinor={group.netMinor} />
          {group.items.map((row) => (
            <TxnRow
              key={row.id}
              title={buildTitle(row, categoryNames)}
              meta={buildMeta(row, accountNames)}
              amountMinor={row.amountMinor}
              isIncome={row.kind === 'income'}
              badges={txnBadges({
                status: row.status as TxnStatus,
                source: row.source as TxnSource,
              })}
              onPress={() => onSelect(row.id)}
            />
          ))}
        </Fragment>
      ))}
    </View>
  )
}

function buildTitle(row: DisplayTxn, categoryNames: ReadonlyMap<string, string>): string {
  const category = categoryNames.get(row.categoryId ?? '') ?? UNCATEGORISED
  const detail = row.merchant ?? row.note
  return detail ? `${category} · ${detail}` : category
}

function buildMeta(row: DisplayTxn, accountNames: ReadonlyMap<string, string>): string {
  const account = accountNames.get(row.accountId)
  const time = timeLabel(row.occurredAt)
  return account ? `${time} · ${account}` : time
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
})
