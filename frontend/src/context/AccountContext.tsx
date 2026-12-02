import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../lib/api'
import type { Account } from '../types'

const STORAGE_KEY = 'tj_selected_account_id'

type AccountContextValue = {
  accounts: Account[]
  accountId: string
  setAccountId: (id: string) => void
  loading: boolean
}

const AccountContext = createContext<AccountContextValue | null>(null)

function readStoredAccountId() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [accountId, setAccountIdState] = useState(readStoredAccountId)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .getAccounts()
      .then((list) => {
        setAccounts(list)
        setAccountIdState((current) => {
          if (current && list.some((a) => String(a.id) === current)) return current
          return ''
        })
      })
      .catch(() => setAccounts([]))
      .finally(() => setLoading(false))
  }, [])

  const setAccountId = useCallback((id: string) => {
    setAccountIdState(id)
    try {
      if (id) localStorage.setItem(STORAGE_KEY, id)
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore quota / private mode */
    }
  }, [])

  const value = useMemo(
    () => ({ accounts, accountId, setAccountId, loading }),
    [accounts, accountId, setAccountId, loading],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}

export function useAccount() {
  const ctx = useContext(AccountContext)
  if (!ctx) throw new Error('useAccount must be used within AccountProvider')
  return ctx
}
