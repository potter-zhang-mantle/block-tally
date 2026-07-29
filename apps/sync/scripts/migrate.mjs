#!/usr/bin/env node
/**
 * Applies apps/sync/db/telemetry.sql against DATABASE_URL (Neon).
 * Usage: DATABASE_URL=postgres://… pnpm --filter @blocktally/sync db:migrate
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL?.trim()
if (!url) {
  console.error('DATABASE_URL is required')
  process.exit(1)
}

const root = dirname(fileURLToPath(import.meta.url))
const sqlText = readFileSync(join(root, '../db/telemetry.sql'), 'utf8')

// Drop line comments first so a statement that starts with `-- header`
// but contains CREATE TABLE is not discarded wholesale.
const withoutLineComments = sqlText
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')

const statements = withoutLineComments
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean)

const sql = neon(url)
for (const statement of statements) {
  await sql.query(statement)
  console.warn(`[db:migrate] ok: ${statement.slice(0, 60).replace(/\s+/g, ' ')}…`)
}

console.warn('[db:migrate] telemetry schema ready')
