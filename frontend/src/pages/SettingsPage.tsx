import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { OptionCategory, OptionItem, SettingsBundle } from '../types'

const SECTIONS: { key: OptionCategory | 'checklist'; title: string }[] = [
  { key: 'entry_reason', title: 'دلایل ورود' },
  { key: 'exit_reason', title: 'دلایل خروج' },
  { key: 'checklist', title: 'چک‌لیست معاملاتی' },
  { key: 'emotion_before', title: 'احساسات قبل از معامله' },
  { key: 'emotion_after', title: 'احساسات بعد از معامله' },
  { key: 'entry_motivation', title: 'انگیزه ورود' },
  { key: 'no_trade_reason', title: 'دلایل عدم معامله (مرور روزانه)' },
  { key: 'day_feeling', title: 'حس کلی روز (مرور روزانه)' },
]

type Editable = { id: number; label: string }

function ListEditor({
  title,
  items,
  draft,
  onDraftChange,
  onAdd,
  onLabelChange,
  onLabelBlur,
  onRemove,
}: {
  title: string
  items: Editable[]
  draft: string
  onDraftChange: (v: string) => void
  onAdd: () => void
  onLabelChange: (id: number, label: string) => void
  onLabelBlur: (id: number, label: string) => void
  onRemove: (id: number) => void
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
      <h2 className="mb-4 text-base font-medium">{title}</h2>
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              onAdd()
            }
          }}
          placeholder="مورد جدید..."
          className="min-w-[220px] flex-1 rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
        />
        <button
          type="button"
          onClick={onAdd}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-surface-950 hover:brightness-110"
        >
          افزودن
        </button>
      </div>
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-850/60 px-3 py-2"
          >
            <input
              value={item.label}
              onChange={(e) => onLabelChange(item.id, e.target.value)}
              onBlur={(e) => onLabelBlur(item.id, e.target.value)}
              className="min-w-[180px] flex-1 rounded-lg border border-line bg-surface-900 px-3 py-1.5 text-sm text-text"
            />
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="rounded-lg border border-danger/40 px-3 py-1.5 text-sm text-danger hover:bg-danger/10"
            >
              حذف
            </button>
          </li>
        ))}
        {items.length === 0 && (
          <li className="px-1 py-3 text-sm text-muted">موردی ثبت نشده است</li>
        )}
      </ul>
    </section>
  )
}

export function SettingsPage() {
  const [data, setData] = useState<SettingsBundle | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    const bundle = await api.getSettings()
    setData(bundle)
  }

  useEffect(() => {
    load().catch((e) => setError(String(e)))
  }, [])

  const flash = (text: string) => {
    setMessage(text)
    setError('')
    window.setTimeout(() => setMessage(''), 2000)
  }

  const itemsFor = (key: OptionCategory | 'checklist'): Editable[] => {
    if (!data) return []
    if (key === 'checklist') return data.checklist.map((i) => ({ id: i.id, label: i.label }))
    const list = data[key] || []
    return list.map((i) => ({ id: i.id, label: i.label }))
  }

  const setLocalLabel = (key: OptionCategory | 'checklist', id: number, label: string) => {
    setData((prev) => {
      if (!prev) return prev
      if (key === 'checklist') {
        return {
          ...prev,
          checklist: prev.checklist.map((i) => (i.id === id ? { ...i, label } : i)),
        }
      }
      return {
        ...prev,
        [key]: prev[key].map((i: OptionItem) => (i.id === id ? { ...i, label } : i)),
      }
    })
  }

  const addItem = async (key: OptionCategory | 'checklist') => {
    const label = (drafts[key] || '').trim()
    if (!label) return
    try {
      if (key === 'checklist') await api.createChecklistItem(label)
      else await api.createOption(key, label)
      setDrafts((d) => ({ ...d, [key]: '' }))
      await load()
      flash('افزوده شد')
    } catch (e) {
      setError(String(e))
    }
  }

  const persistLabel = async (key: OptionCategory | 'checklist', id: number, label: string) => {
    const trimmed = label.trim()
    if (!trimmed) {
      await load()
      return
    }
    try {
      if (key === 'checklist') await api.updateChecklistItem(id, { label: trimmed })
      else await api.updateOption(id, { label: trimmed })
      await load()
      flash('ذخیره شد')
    } catch (e) {
      setError(String(e))
      await load()
    }
  }

  const removeItem = async (key: OptionCategory | 'checklist', id: number) => {
    try {
      if (key === 'checklist') await api.deleteChecklistItem(id)
      else await api.deleteOption(id)
      await load()
      flash('حذف شد')
    } catch (e) {
      setError(String(e))
    }
  }

  if (!data) {
    return <div className="text-muted">{error || 'در حال بارگذاری...'}</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">تنظیمات ژورنال</h1>
        <p className="mt-1 text-sm text-muted">
          گزینه‌های فرم معامله را اضافه، ویرایش یا حذف کنید. تغییرات بلافاصله در فرم ژورنال اعمال می‌شوند.
        </p>
      </div>

      {message ? (
        <div className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {SECTIONS.map((section) => (
        <ListEditor
          key={section.key}
          title={section.title}
          items={itemsFor(section.key)}
          draft={drafts[section.key] || ''}
          onDraftChange={(v) => setDrafts((d) => ({ ...d, [section.key]: v }))}
          onAdd={() => addItem(section.key)}
          onLabelChange={(id, label) => setLocalLabel(section.key, id, label)}
          onLabelBlur={(id, label) => persistLabel(section.key, id, label)}
          onRemove={(id) => removeItem(section.key, id)}
        />
      ))}
    </div>
  )
}
