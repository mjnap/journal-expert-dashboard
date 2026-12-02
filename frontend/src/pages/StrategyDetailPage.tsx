import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDateTime, formatR, formatWeekday } from '../lib/format'
import type { BacktestCase, BacktestStats, Strategy } from '../types'

export function StrategyDetailPage() {
  const { id } = useParams()
  const strategyId = Number(id)
  const navigate = useNavigate()
  const [strategy, setStrategy] = useState<Strategy | null>(null)
  const [cases, setCases] = useState<BacktestCase[]>([])
  const [stats, setStats] = useState<BacktestStats | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [editingMeta, setEditingMeta] = useState(false)
  const [name, setName] = useState('')
  const [rules, setRules] = useState('')
  const [checklist, setChecklist] = useState<string[]>([])
  const [checklistDraft, setChecklistDraft] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)

  const load = async () => {
    const [s, list, st] = await Promise.all([
      api.getStrategy(strategyId),
      api.listBacktestCases(strategyId, {
        result: resultFilter || undefined,
        limit: 300,
      }),
      api.getBacktestStats(strategyId),
    ])
    setStrategy(s)
    setName(s.name)
    setRules(s.rules_summary || '')
    setChecklist(s.checklist || [])
    setCases(list.items)
    setStats(st)
  }

  useEffect(() => {
    if (!Number.isFinite(strategyId)) return
    load().catch((e) => setError(String(e)))
  }, [strategyId, resultFilter])

  const addChecklistItem = () => {
    const label = checklistDraft.trim()
    if (!label) return
    if (checklist.includes(label)) {
      setChecklistDraft('')
      return
    }
    setChecklist([...checklist, label])
    setChecklistDraft('')
  }

  const saveMeta = async () => {
    if (!name.trim()) return
    setSavingMeta(true)
    setError('')
    setMessage('')
    try {
      const updated = await api.updateStrategy(strategyId, {
        name: name.trim(),
        checklist,
        rules_summary: rules || null,
      })
      setStrategy(updated)
      setEditingMeta(false)
      setMessage('استراتژی ذخیره شد')
    } catch (e) {
      setError(String(e))
    } finally {
      setSavingMeta(false)
    }
  }

  const cancelMeta = () => {
    if (!strategy) return
    setName(strategy.name)
    setRules(strategy.rules_summary || '')
    setChecklist(strategy.checklist || [])
    setChecklistDraft('')
    setEditingMeta(false)
  }

  if (!strategy) {
    return <div className="text-muted">{error || 'در حال بارگذاری...'}</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/backtest" className="text-sm text-muted hover:text-accent">
            ← بازگشت به استراتژی‌ها
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{strategy.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {(strategy.checklist || []).length} آیتم چک‌لیست
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!editingMeta ? (
            <button
              type="button"
              onClick={() => setEditingMeta(true)}
              className="rounded-lg border border-line px-3 py-2 text-sm"
            >
              ویرایش استراتژی
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => window.open(api.backtestExportUrl(strategyId, 'csv'), '_blank')}
            className="rounded-lg border border-line px-3 py-2 text-sm"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.open(api.backtestExportUrl(strategyId, 'xlsx'), '_blank')}
            className="rounded-lg border border-line px-3 py-2 text-sm"
          >
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.open(api.backtestExportUrl(strategyId, 'json'), '_blank')}
            className="rounded-lg border border-line px-3 py-2 text-sm"
          >
            JSON Spec
          </button>
          <button
            type="button"
            onClick={() => navigate(`/backtest/${strategyId}/cases/new`)}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950"
          >
            کیس جدید
          </button>
        </div>
      </div>

      {message ? (
        <div className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
        {editingMeta ? (
          <div className="space-y-4">
            <label className="flex flex-col gap-1 text-xs text-muted">
              نام
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
              />
            </label>
            <div>
              <div className="mb-2 text-xs text-muted">چک‌لیست استراتژی</div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={checklistDraft}
                  onChange={(e) => setChecklistDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addChecklistItem()
                    }
                  }}
                  placeholder="آیتم جدید..."
                  className="min-w-48 flex-1 rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
                />
                <button
                  type="button"
                  onClick={addChecklistItem}
                  className="rounded-lg border border-line px-3 py-2 text-sm"
                >
                  افزودن
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {checklist.map((label, idx) => (
                  <div
                    key={`${label}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-850/50 px-3 py-2 text-sm"
                  >
                    <span>{label}</span>
                    <button
                      type="button"
                      className="text-danger"
                      onClick={() => setChecklist(checklist.filter((_, i) => i !== idx))}
                    >
                      حذف
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-1 text-xs text-muted">
              توضیحات
              <textarea
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                className="min-h-20 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={cancelMeta}
                className="rounded-xl border border-line px-4 py-2 text-sm text-muted"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={savingMeta}
                onClick={saveMeta}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950 disabled:opacity-50"
              >
                ذخیره
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {strategy.rules_summary ? (
              <p className="text-sm whitespace-pre-wrap">{strategy.rules_summary}</p>
            ) : (
              <p className="text-sm text-muted">توضیحاتی ثبت نشده</p>
            )}
            <div>
              <div className="mb-2 text-xs text-muted">چک‌لیست استراتژی</div>
              {(strategy.checklist || []).length === 0 ? (
                <div className="text-sm text-muted">آیتمی تعریف نشده</div>
              ) : (
                <ul className="space-y-1 text-sm">
                  {(strategy.checklist || []).map((label) => (
                    <li key={label} className="rounded-lg bg-surface-850/60 px-3 py-2">
                      {label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
            <div className="text-xs text-muted">کل کیس‌ها</div>
            <div className="mt-2 text-2xl font-semibold">{stats.total_cases}</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
            <div className="text-xs text-muted">Win Rate</div>
            <div className="mt-2 text-2xl font-semibold">{stats.win_rate.toFixed(1)}%</div>
            <div className="mt-1 text-xs text-muted">
              <span className="text-ok">{stats.wins}</span> /{' '}
              <span className="text-danger">{stats.losses}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
            <div className="text-xs text-muted">Average R</div>
            <div className="mt-2 text-2xl font-semibold">{formatR(stats.average_r)}</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
            <div className="text-xs text-muted">Profit Factor</div>
            <div className="mt-2 text-2xl font-semibold">
              {stats.profit_factor == null ? '—' : stats.profit_factor.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {stats && (
        <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
          <h2 className="mb-3 font-medium">دلایل ورود پرتکرار</h2>
          <div className="max-h-48 space-y-2 overflow-auto text-sm">
            {Object.entries(stats.by_entry_reason).length === 0 && (
              <div className="text-muted">هنوز داده‌ای نیست</div>
            )}
            {Object.entries(stats.by_entry_reason)
              .sort((a, b) => Number(b[1].count) - Number(a[1].count))
              .slice(0, 8)
              .map(([reason, v]) => (
                <div
                  key={reason}
                  className="flex justify-between gap-2 rounded-lg bg-surface-850/60 px-3 py-2"
                >
                  <span className="truncate">{reason}</span>
                  <span className="shrink-0 text-muted">
                    {v.count} · WR {v.win_rate}%
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value)}
          className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm"
        >
          <option value="">همه نتایج</option>
          <option value="Win">Win</option>
          <option value="Loss">Loss</option>
          <option value="BE">BE</option>
          <option value="Invalid">Invalid</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface-900/70">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-3 text-start font-medium">زمان NY</th>
              <th className="px-4 py-3 text-start font-medium">روز</th>
              <th className="px-4 py-3 text-start font-medium">سشن</th>
              <th className="px-4 py-3 text-start font-medium">نماد</th>
              <th className="px-4 py-3 text-start font-medium">جهت</th>
              <th className="px-4 py-3 text-start font-medium">نتیجه</th>
              <th className="px-4 py-3 text-start font-medium">R</th>
              <th className="px-4 py-3 text-start font-medium">مدت</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => (
              <tr
                key={c.id}
                onClick={() => navigate(`/backtest/${strategyId}/cases/${c.id}`)}
                className="cursor-pointer border-b border-line/70 hover:bg-surface-850/60"
              >
                <td className="px-4 py-3 text-accent">{formatDateTime(c.setup_time_ny)}</td>
                <td className="px-4 py-3">{formatWeekday(c.weekday || c.setup_time_ny)}</td>
                <td className="px-4 py-3">{c.session || '—'}</td>
                <td className="px-4 py-3">{c.symbol}</td>
                <td className="px-4 py-3">{c.direction}</td>
                <td
                  className={`px-4 py-3 ${
                    c.result === 'Win' ? 'text-ok' : c.result === 'Loss' ? 'text-danger' : ''
                  }`}
                >
                  {c.result || '—'}
                </td>
                <td className="px-4 py-3">{formatR(c.realized_r)}</td>
                <td className="px-4 py-3">
                  {c.duration_minutes == null ? '—' : `${c.duration_minutes}د`}
                </td>
              </tr>
            ))}
            {cases.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted">
                  کیسی ثبت نشده است
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
