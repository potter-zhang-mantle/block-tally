import { account, budget, category, oplog, txn } from './schema'
import { seedDefaults, type AppDatabase } from './seed'

export interface LedgerReset {
  /** Destructive and irreversible. The caller must confirm with the user. */
  clearLedger: () => Promise<void>
}

/**
 * Wipes the local ledger back to a freshly-installed state (设置 · 清空本机账本).
 *
 * Scope decisions, all of them user-visible:
 *
 * - **oplog is cleared.** Every entry carries the full row payload — amounts,
 *   merchants, notes. Keeping it would mean the data was never really deleted.
 *   When sync lands in Phase 1 this needs revisiting: rows already pushed to
 *   other devices are not covered by a local clear.
 * - **Defaults are re-seeded.** A ledger with no account and no category
 *   cannot record anything, so an empty-empty state is a dead end.
 * - **`settings` survives.** Currency and payday are preferences, not ledger
 *   content; resetting them would silently move someone's accounting month.
 * - **Telemetry survives.** It holds no ledger content (only buckets) and has
 *   its own opt-out that deletes it.
 */
export function createLedgerReset(db: AppDatabase): LedgerReset {
  return {
    async clearLedger() {
      // Single transaction: a partial clear could leave the ledger with
      // transactions but no accounts, which renders as rows with no owner.
      db.transaction((tx) => {
        tx.delete(txn).run()
        tx.delete(budget).run()
        tx.delete(category).run()
        tx.delete(account).run()
        tx.delete(oplog).run()
      })

      await seedDefaults(db)
    },
  }
}
