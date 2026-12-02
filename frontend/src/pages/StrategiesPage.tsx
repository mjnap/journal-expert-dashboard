import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { formatR } from '../lib/format'
import type { Strategy } from '../types'

type SortKey = 'name' | 'case_count' | 'win_rate' | 'average_r'

export function StrategiesPage() {
  const [items, setItems] = useState<Strategy[]>([])
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [checklistDraft, setChecklistDraft] = useState('')
  const [checklist, setChecklist] = useState<string[]>([])
  const [rules, setRules] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('case_count')
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc')

  const load = () =>
    api
      .listStrategies()
      .then(setItems)
      .catch((e) => setError(String(e)))

  useEffect(() => {
    load()
  }, [])

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const sorted = useMemo(() => {
    const rows = [...items]
    rows.sort((a, b) => {
      if (sortKey === 'name') {
        const cmp = a.name.localeCompare(b.name, 'fa')
        return sortDir === 'asc' ? cmp : -cmp
      }
      const av =
        sortKey === 'average_r' ? (a.average_r ?? Number.NEGATIVE_INFINITY) : (a[sortKey] ?? 0)
      const bv =
        sortKey === 'average_r' ? (b.average_r ?? Number.NEGATIVE_INFINITY) : (b[sortKey] ?? 0)
      if (av === bv) return a.name.localeCompare(b.name, 'fa')
      return sortDir === 'desc' ? (bv > av ? 1 : -1) : av > bv ? 1 : -1
    })
    return rows
  }, [items, sortKey, sortDir])

  const sortMark = (key: SortKey) => {
    if (sortKey !== key) return ''
    return sortDir === 'desc' ? ' ↓' : ' ↑'
  }

  const resetForm = () => {
    setName('')
    setChecklist([])
    setChecklistDraft('')
    setRules('')
  }

  const closeForm = () => {
    setShowForm(false)
    resetForm()
  }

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

  const create = async () => {
    if (!name.trim()) return
    setError('')
    try {
      await api.createStrategy({
        name: name.trim(),
        checklist,
        rules_summary: rules || null,
        status: 'active',
      })
      resetForm()
      setShowForm(false)
      setMessage('استراتژی ساخته شد')
      await load()
    } catch (e) {
      setError(String(e))
    }
  }

  const removeStrategy = async (s: Strategy) => {
    const ok = confirm(
      `استراتژی «${s.name}» و همه کیس‌هایش حذف شود؟\nاین کار قابل بازگشت نیست.`,
    )
    if (!ok) return
    setError('')
    setMessage('')
    try {
      await api.deleteStrategy(s.id)
      setMessage(`استراتژی «${s.name}» حذف شد`)
      await load()
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">بک‌تست</h1>
        </div>
        {!showForm ? (
          <button
            type="button"
            onClick={() => {
              setMessage('')
              setError('')
              setShowForm(true)
            }}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950 hover:brightness-110"
          >
            استراتژی جدید
          </button>
        ) : null}
      </div>

      {message ? (
        <div className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {showForm ? (
        <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-medium">تعریف استراتژی جدید</h2>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-text"
            >
              انصراف
            </button>
          </div>
          <label className="flex flex-col gap-1 text-xs text-muted">
            نام
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
            />
          </label>

          <div className="mt-4">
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
              {checklist.length === 0 && (
                <div className="text-sm text-muted">هنوز آیتمی اضافه نشده</div>
              )}
            </div>
          </div>

          <label className="mt-4 flex flex-col gap-1 text-xs text-muted">
            توضیحات
            <textarea
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              placeholder="توضیحات استراتژی..."
              className="min-h-20 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={create}
            className="mt-3 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950 hover:brightness-110"
          >
            ایجاد استراتژی
          </button>
        </section>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface-900/70">
        <table className="w-full min-w-[760px] table-fixed text-sm">
          <colgroup>
            <col className="w-[40%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[16%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="px-4 py-3 text-start font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className={`inline-flex items-center gap-1 hover:text-text ${
                    sortKey === 'name' ? 'text-accent' : ''
                  }`}
                >
                  استراتژی{sortMark('name')}
                </button>
              </th>
              <th className="px-4 py-3 text-start font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('case_count')}
                  className={`inline-flex items-center gap-1 hover:text-text ${
                    sortKey === 'case_count' ? 'text-accent' : ''
                  }`}
                >
                  تعداد کیس{sortMark('case_count')}
                </button>
              </th>
              <th className="px-4 py-3 text-start font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('win_rate')}
                  className={`inline-flex items-center gap-1 hover:text-text ${
                    sortKey === 'win_rate' ? 'text-accent' : ''
                  }`}
                >
                  وین‌ریت{sortMark('win_rate')}
                </button>
              </th>
              <th className="px-4 py-3 text-start font-medium">
                <button
                  type="button"
                  onClick={() => toggleSort('average_r')}
                  className={`inline-flex items-center gap-1 hover:text-text ${
                    sortKey === 'average_r' ? 'text-accent' : ''
                  }`}
                >
                  میانگین ریوارد{sortMark('average_r')}
                </button>
              </th>
              <th className="px-4 py-3 text-end font-medium" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((s) => (
              <tr key={s.id} className="border-b border-line/70 hover:bg-surface-850/50">
                <td className="px-4 py-3 text-start align-middle">
                  <Link to={`/backtest/${s.id}`} className="block min-w-0">
                    <div className="truncate font-medium hover:text-accent">{s.name}</div>
                    <div className="mt-0.5 text-xs text-muted">
                      {(s.checklist || []).length} آیتم چک‌لیست
                      {s.status !== 'active' ? ' · آرشیو' : ''}
                    </div>
                  </Link>
                </td>
                <td className="px-4 py-3 text-start align-middle tabular-nums">{s.case_count}</td>
                <td className="px-4 py-3 text-start align-middle tabular-nums">
                  {(s.win_rate ?? 0).toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-start align-middle tabular-nums">
                  {formatR(s.average_r)}
                </td>
                <td className="px-4 py-3 text-end align-middle">
                  <div className="inline-flex items-center justify-end gap-2">
                    <Link to={`/backtest/${s.id}`} className="text-xs text-accent hover:underline">
                      مشاهده
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeStrategy(s)}
                      className="rounded-lg border border-danger/40 px-2.5 py-1 text-xs text-danger hover:bg-danger/10"
                    >
                      حذف
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && !showForm && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  هنوز استراتژی‌ای نساخته‌اید. با دکمه «استراتژی جدید» شروع کنید.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
