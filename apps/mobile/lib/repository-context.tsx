import { createContext, useContext } from 'react'
import type { LedgerRepository } from '@blocktally/db'

const RepoContext = createContext<LedgerRepository | null>(null)

export const RepositoryProvider = RepoContext.Provider

export function useRepository(): LedgerRepository {
  const repo = useContext(RepoContext)
  if (!repo) throw new Error('RepositoryProvider missing')
  return repo
}
