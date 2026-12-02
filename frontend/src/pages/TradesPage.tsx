import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiltersBar } from '../components/FiltersBar'
import { useAccount } from '../context/AccountContext'
import { api } from '../lib/api'
import { formatDateTime, formatMoney, formatR, journalLabel } from '../lib/format'
import type { Filters, Trade } from '../types'

const emptyFilters: Filters = {
  account_id: '',
  symbol: '',
  date_from: '',
  date_to: '',
}

export function TradesPage() {
  const navigate = useNavigate()
  const { accountId } = useAccount()
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [statusFilter, setStatusFilter] = useState('')
  const [trades, setTrades] = useState<Trade[]>([])
  const [total, setTotal] = useState(0)
  const [symbols, setSymbols] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api.getSymbols().then(setSymbols)
  }, [])

  useEffect(() => {
    const q = {
      account_id: accountId,
      symbol: filters.symbol,
      date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
      date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
      journal_status: statusFilter,
      limit: 200,
    }
    api
      .getTrades(q)
      .then((res) => {
        setTrades(res.items)
        setTotal(res.total)
        setError('')
      })
      .catch((e) => setError(String(e)))
  }, [filters, statusFilter, accountId])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">فهرست معاملات</h1>
          <p className="mt-1 text-sm text-muted">{total} معامله</p>
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted">
          وضعیت ژورنال
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
          >
            <option value="">همه</option>
            <option value="incomplete">ناقص / پیش‌نویس</option>
            <option value="completed">تکمیل‌شده</option>
            <option value="draft">پیش‌نویس</option>
          </select>
        </label>
      </div>

      <FiltersBar
        filters={filters}
        symbols={symbols}
        onChange={setFilters}
        onExport={(format) => {
          const q = {
            account_id: accountId,
            symbol: filters.symbol,
            date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
            date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
          }
          window.open(api.exportUrl(format, q), '_blank')
        }}
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface-900/70">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 text-start font-medium">تاریخ</th>
              <th className="px-4 py-3 text-start font-medium">حساب</th>
              <th className="px-4 py-3 text-start font-medium">Symbol</th>
              <th className="px-4 py-3 text-start font-medium">Direction</th>
              <th className="px-4 py-3 text-start font-medium">نتیجه مالی</th>
              <th className="px-4 py-3 text-start font-medium">R Multiple</th>
              <th className="px-4 py-3 text-start font-medium">وضعیت ژورنال</th>
            </tr>
          </thead>
          <tbody>
            {trades.map((t) => (
              <tr
                key={t.id}
                onClick={() => navigate(`/trades/${t.id}`)}
                className={`cursor-pointer border-b border-line/70 hover:bg-surface-850/60 ${
                  t.journal_status !== 'completed' ? 'bg-accent-2/5' : ''
                }`}
              >
                <td className="px-4 py-3 text-accent">{formatDateTime(t.exit_time_ny)}</td>
                <td className="px-4 py-3">
                  <div>{t.account.account_name || t.account.account_number}</div>
                  <div className="text-xs text-muted">{t.account.broker}</div>
                </td>
                <td className="px-4 py-3">{t.symbol}</td>
                <td className="px-4 py-3">{t.direction}</td>
                <td className={`px-4 py-3 ${t.net_profit >= 0 ? 'text-ok' : 'text-danger'}`}>
                  {formatMoney(t.net_profit)}
                </td>
                <td className="px-4 py-3">{formatR(t.realized_r)}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-md px-2 py-1 text-xs ${
                      t.journal_status === 'completed'
                        ? 'bg-ok/15 text-ok'
                        : 'bg-accent-2/15 text-accent-2'
                    }`}
                  >
                    {journalLabel(t.journal_status)}
                  </span>
                </td>
              </tr>
            ))}
            {trades.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted">
                  موردی یافت نشد
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
