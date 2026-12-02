import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { FiltersBar } from '../components/FiltersBar'
import { StatCard } from '../components/StatCard'
import { useAccount } from '../context/AccountContext'
import { api } from '../lib/api'
import { formatDate, formatDateTime, formatMoney, formatR, journalLabel } from '../lib/format'
import type { Filters, Stats, Trade } from '../types'

const emptyFilters: Filters = {
  account_id: '',
  symbol: '',
  date_from: '',
  date_to: '',
}

export function DashboardPage() {
  const navigate = useNavigate()
  const { accountId } = useAccount()
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [stats, setStats] = useState<Stats | null>(null)
  const [trades, setTrades] = useState<Trade[]>([])
  const [symbols, setSymbols] = useState<string[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getSymbols()
      .then(setSymbols)
      .catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    const q = {
      account_id: accountId,
      symbol: filters.symbol,
      date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
      date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
    }
    Promise.all([api.getStats(q), api.getTrades({ ...q, limit: 8 })])
      .then(([st, list]) => {
        setStats(st)
        setTrades(list.items)
        setError('')
      })
      .catch((e) => setError(String(e)))
  }, [filters, accountId])

  const exportFile = (format: 'csv' | 'xlsx') => {
    const q = {
      account_id: accountId,
      symbol: filters.symbol,
      date_from: filters.date_from ? `${filters.date_from}T00:00:00` : '',
      date_to: filters.date_to ? `${filters.date_to}T23:59:59` : '',
    }
    window.open(api.exportUrl(format, q), '_blank')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">نمای کلی عملکرد</h1>
        <p className="mt-1 text-sm text-muted">خلاصه معاملات ثبت‌شده و وضعیت تکمیل ژورنال</p>
      </div>

      <FiltersBar
        filters={filters}
        symbols={symbols}
        onChange={setFilters}
        onExport={exportFile}
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="کل معاملات" value={String(stats.total_trades)} />
          <StatCard
            label="برنده / بازنده"
            value={
              <>
                <span className="text-ok">{stats.wins}</span>
                <span className="text-muted"> / </span>
                <span className="text-danger">{stats.losses}</span>
              </>
            }
            hint={`Break Even: ${stats.break_evens}`}
          />
          <StatCard label="Win Rate" value={`${stats.win_rate.toFixed(1)}%`} />
          <StatCard
            label="Net P/L"
            value={formatMoney(stats.net_profit)}
            tone={stats.net_profit >= 0 ? 'ok' : 'danger'}
          />
          <StatCard label="Average R" value={formatR(stats.average_r)} />
          <StatCard
            label="Profit Factor"
            value={stats.profit_factor === null ? '—' : stats.profit_factor.toFixed(2)}
          />
          <StatCard
            label="ژورنال ناقص"
            value={String(stats.incomplete_journals)}
            tone={stats.incomplete_journals > 0 ? 'warn' : 'ok'}
          />
        </div>
      )}

      <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-medium">Equity Curve</h2>
          <span className="text-xs text-muted">بر اساس زمان خروج (نیویورک)</span>
        </div>
        <div className="h-72">
          {stats && stats.equity_curve.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.equity_curve}>
                <defs>
                  <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3d9c78" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#3d9c78" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#273544" strokeDasharray="3 3" />
                <XAxis
                  dataKey="time"
                  tickFormatter={(v) => formatDate(String(v))}
                  stroke="#93a4b8"
                  fontSize={11}
                />
                <YAxis stroke="#93a4b8" fontSize={11} />
                <Tooltip
                  contentStyle={{ background: '#16202b', border: '1px solid #2c3a4a' }}
                  labelFormatter={(v) => formatDateTime(String(v))}
                />
                <Area type="monotone" dataKey="equity" stroke="#3d9c78" fill="url(#eq)" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted">
              هنوز معامله‌ای برای رسم منحنی وجود ندارد
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface-900/70">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-medium">آخرین معاملات</h2>
          <Link to="/trades" className="text-sm text-accent hover:underline">
            مشاهده همه
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-3 text-start font-medium">تاریخ خروج</th>
                <th className="px-4 py-3 text-start font-medium">نماد</th>
                <th className="px-4 py-3 text-start font-medium">جهت</th>
                <th className="px-4 py-3 text-start font-medium">نتیجه</th>
                <th className="px-4 py-3 text-start font-medium">R</th>
                <th className="px-4 py-3 text-start font-medium">ژورنال</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => navigate(`/trades/${t.id}`)}
                  className="cursor-pointer border-b border-line/70 hover:bg-surface-850/60"
                >
                  <td className="px-4 py-3 text-accent">{formatDateTime(t.exit_time_ny)}</td>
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
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    معامله‌ای ثبت نشده است
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
