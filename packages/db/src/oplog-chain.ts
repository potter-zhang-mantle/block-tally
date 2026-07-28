import { canonicalOplog, sha256Hex } from './hash'

export interface OplogInsert {
  opId: string
  hlc: string
  deviceId: string
  tableName: string
  rowId: string
  op: 'upsert' | 'delete'
  payload: string | null
  prevHash: string
  syncedAt: null
}

export function buildHlc(deviceId: string, counter: number, nowMs: number): string {
  const phys = String(nowMs).padStart(13, '0')
  const cnt = String(counter).padStart(4, '0')
  return `${phys}:${cnt}:${deviceId.slice(0, 8)}`
}

/** Hash of a row, i.e. the `prevHash` the next entry in the chain must carry. */
export function hashOplogRow(row: Omit<OplogInsert, 'syncedAt'>): Promise<string> {
  return sha256Hex(canonicalOplog(row))
}

/** First link when the log is empty — deterministic per device. */
export function genesisHash(deviceId: string): Promise<string> {
  return sha256Hex(deviceId)
}
