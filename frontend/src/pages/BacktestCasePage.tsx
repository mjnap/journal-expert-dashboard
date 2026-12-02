import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDateTime, formatWeekday, sessionFromNy, weekdayFromNy } from '../lib/format'
import type { BacktestCase } from '../types'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
      <h2 className="mb-4 text-base font-medium">{title}</h2>
      {children}
    </section>
  )
}

function ChipMulti({
  options,
  values,
  onChange,
  readOnly = false,
}: {
  options: string[]
  values: string[]
  onChange: (next: string[]) => void
  readOnly?: boolean
}) {
  if (readOnly) {
    if (!values.length) return <span className="text-sm text-muted">—</span>
    return (
      <div className="flex flex-wrap gap-2">
        {values.map((v) => (
          <span
            key={v}
            className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent"
          >
            {v}
          </span>
        ))}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = values.includes(opt)
        return (
          <button
            key={opt}
            type="button"
            onClick={() =>
              onChange(active ? values.filter((x) => x !== opt) : [...values, opt])
            }
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              active
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line text-muted hover:text-text'
            }`}
          >
            {opt}
          </button>
        )
      })}
    </div>
  )
}

type FormState = {
  setup_time_ny: string
  symbol: string
  direction: string
  entry_timeframe: string
  entry_reasons: string[]
  entry_notes: string
  checklist_labels: string[]
  expected_rr: string
  realized_r: string
  mfe_r: string
  duration_minutes: string
  result: string
  exit_reasons: string[]
  exit_notes: string
  notes: string
}

function emptyForm(): FormState {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
  return {
    setup_time_ny: local,
    symbol: 'XAUUSD',
    direction: 'Buy',
    entry_timeframe: '15M',
    entry_reasons: [],
    entry_notes: '',
    checklist_labels: [],
    expected_rr: '',
    realized_r: '',
    mfe_r: '',
    duration_minutes: '',
    result: '',
    exit_reasons: [],
    exit_notes: '',
    notes: '',
  }
}

function fromCase(c: BacktestCase): FormState {
  const t = c.setup_time_ny.slice(0, 16)
  return {
    setup_time_ny: t,
    symbol: c.symbol,
    direction: c.direction,
    entry_timeframe: c.entry_timeframe || '',
    entry_reasons: c.entry_reasons || [],
    entry_notes: c.entry_notes || '',
    checklist_labels: c.checklist_labels || [],
    expected_rr: c.expected_rr?.toString() || '',
    realized_r: c.realized_r?.toString() || '',
    mfe_r: c.mfe_r?.toString() || '',
    duration_minutes: c.duration_minutes?.toString() || '',
    result: c.result || '',
    exit_reasons: c.exit_reasons || [],
    exit_notes: c.exit_notes || '',
    notes: c.notes || '',
  }
}

function toPayload(form: FormState) {
  const num = (v: string) => (v === '' ? null : Number(v))
  return {
    setup_time_ny: form.setup_time_ny.length === 16 ? `${form.setup_time_ny}:00` : form.setup_time_ny,
    symbol: form.symbol,
    direction: form.direction,
    entry_timeframe: form.entry_timeframe || null,
    entry_reasons: form.entry_reasons,
    entry_notes: form.entry_notes || null,
    checklist_labels: form.checklist_labels,
    expected_rr: num(form.expected_rr),
    realized_r: num(form.realized_r),
    mfe_r: num(form.mfe_r),
    duration_minutes: num(form.duration_minutes),
    result: form.result || null,
    exit_reasons: form.exit_reasons,
    exit_notes: form.exit_notes || null,
    notes: form.notes || null,
  }
}

export function BacktestCasePage() {
  const { strategyId: sid, caseId } = useParams()
  const strategyId = Number(sid)
  const isNew = caseId === 'new' || !caseId
  const numericCaseId = isNew ? null : Number(caseId)
  const navigate = useNavigate()

  const [form, setForm] = useState<FormState>(emptyForm())
  const [caseData, setCaseData] = useState<BacktestCase | null>(null)
  const [editing, setEditing] = useState(isNew)
  const [entryReasons, setEntryReasons] = useState<string[]>([])
  const [exitReasons, setExitReasons] = useState<string[]>([])
  const [checklist, setChecklist] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [timeframeNote, setTimeframeNote] = useState('')

  const loadOptions = async () => {
    const [s, strategy] = await Promise.all([
      api.getSettings(),
      api.getStrategy(strategyId),
    ])
    setEntryReasons(s.entry_reason.map((i) => i.label))
    setExitReasons(s.exit_reason.map((i) => i.label))
    setChecklist(strategy.checklist || [])
  }

  const loadCase = async (id: number) => {
    const c = await api.getBacktestCase(id)
    setCaseData(c)
    setForm(fromCase(c))
    setEditing(false)
  }

  useEffect(() => {
    if (!Number.isFinite(strategyId)) return
    loadOptions().catch((e) => setError(String(e)))
  }, [strategyId])

  useEffect(() => {
    if (!isNew && numericCaseId) {
      loadCase(numericCaseId).catch((e) => setError(String(e)))
    } else {
      setEditing(true)
      setCaseData(null)
      setForm(emptyForm())
    }
  }, [isNew, numericCaseId])

  const save = async () => {
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const body = toPayload(form)
      if (isNew || !numericCaseId) {
        const created = await api.createBacktestCase(strategyId, body)
        setMessage('کیس ذخیره شد')
        navigate(`/backtest/${strategyId}/cases/${created.id}`, { replace: true })
      } else {
        const updated = await api.updateBacktestCase(numericCaseId, body)
        setCaseData(updated)
        setForm(fromCase(updated))
        setEditing(false)
        setMessage('کیس ذخیره شد')
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = async () => {
    if (numericCaseId) await loadCase(numericCaseId)
    setMessage('')
  }

  const inputCls =
    'rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text disabled:opacity-80'
  const areaCls =
    'min-h-20 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm disabled:opacity-80'

  const checklistOptions = Array.from(
    new Set([...checklist, ...form.checklist_labels.filter((l) => !checklist.includes(l))]),
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/backtest/${strategyId}`} className="text-sm text-muted hover:text-accent">
            ← بازگشت به استراتژی
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">
            {isNew ? 'کیس بک‌تست جدید' : `${form.symbol} · ${form.direction}`}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {editing ? 'حالت ویرایش' : 'حالت مشاهده'}
            {!isNew ? ` · ${formatDateTime(form.setup_time_ny)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-xl border border-line bg-surface-800 px-4 py-2 text-sm"
            >
              ویرایش
            </button>
          ) : (
            <>
              {!isNew && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-muted"
                >
                  انصراف
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950 disabled:opacity-50"
              >
                ذخیره
              </button>
            </>
          )}
          {!isNew && numericCaseId && (
            <button
              type="button"
              className="rounded-xl border border-danger/40 px-4 py-2 text-sm text-danger"
              onClick={async () => {
                if (!confirm('کیس حذف شود؟')) return
                await api.deleteBacktestCase(numericCaseId)
                navigate(`/backtest/${strategyId}`)
              }}
            >
              حذف
            </button>
          )}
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

      <Section title="الف) مشخصات کیس">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            زمان ستاپ (NY)
            <input
              type="datetime-local"
              disabled={!editing}
              value={form.setup_time_ny}
              onChange={(e) => setForm({ ...form, setup_time_ny: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            روز هفته
            <input
              disabled
              readOnly
              value={formatWeekday(weekdayFromNy(form.setup_time_ny))}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            سشن
            <input
              disabled
              readOnly
              value={sessionFromNy(form.setup_time_ny) || '—'}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            نماد
            <input
              disabled={!editing}
              value={form.symbol}
              onChange={(e) => setForm({ ...form, symbol: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            جهت
            <select
              disabled={!editing}
              value={form.direction}
              onChange={(e) => setForm({ ...form, direction: e.target.value })}
              className={inputCls}
            >
              <option value="Buy">Buy</option>
              <option value="Sell">Sell</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            تایم‌فریم ورود
            <input
              disabled={!editing}
              value={form.entry_timeframe}
              onChange={(e) => setForm({ ...form, entry_timeframe: e.target.value })}
              className={inputCls}
            />
          </label>
        </div>
      </Section>

      <Section title="ب) منطق ورود">
        <div className="mb-2 text-xs text-muted">دلایل ورود</div>
        <ChipMulti
          readOnly={!editing}
          options={entryReasons}
          values={form.entry_reasons}
          onChange={(entry_reasons) => setForm({ ...form, entry_reasons })}
        />
        <textarea
          disabled={!editing}
          value={form.entry_notes}
          onChange={(e) => setForm({ ...form, entry_notes: e.target.value })}
          placeholder="توضیح ورود"
          className={`mt-3 ${areaCls}`}
        />
        <div className="mt-4 mb-2 text-xs text-muted">چک‌لیست استراتژی</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {(editing
            ? checklistOptions
            : checklistOptions.filter((l) => form.checklist_labels.includes(l))
          ).map((label) => {
            const checked = form.checklist_labels.includes(label)
            return (
              <label
                key={label}
                className="flex items-start gap-3 rounded-xl border border-line bg-surface-850/50 px-3 py-2 text-sm"
              >
                <input
                  type="checkbox"
                  disabled={!editing}
                  checked={checked}
                  onChange={() =>
                    setForm({
                      ...form,
                      checklist_labels: checked
                        ? form.checklist_labels.filter((x) => x !== label)
                        : [...form.checklist_labels, label],
                    })
                  }
                  className="mt-1"
                />
                <span>{label}</span>
              </label>
            )
          })}
          {checklistOptions.length === 0 && (
            <div className="text-sm text-muted">
              برای این استراتژی چک‌لیستی تعریف نشده. از صفحه استراتژی اضافه کنید.
            </div>
          )}
          {!editing && form.checklist_labels.length === 0 && checklistOptions.length > 0 && (
            <div className="text-sm text-muted">—</div>
          )}
        </div>
      </Section>

      <Section title="ج) مدیریت معامله">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Expected RR
            <input
              type="number"
              step="any"
              disabled={!editing}
              value={form.expected_rr}
              onChange={(e) => setForm({ ...form, expected_rr: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Realized R
            <input
              type="number"
              step="any"
              disabled={!editing}
              value={form.realized_r}
              onChange={(e) => setForm({ ...form, realized_r: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            حداکثر R رسیده (MFE)
            <input
              type="number"
              step="any"
              disabled={!editing}
              value={form.mfe_r}
              onChange={(e) => setForm({ ...form, mfe_r: e.target.value })}
              placeholder="مثلاً 2.5"
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            مدت معامله (دقیقه)
            <input
              type="number"
              step="any"
              min="0"
              disabled={!editing}
              value={form.duration_minutes}
              onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
              placeholder="مثلاً 45"
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            نتیجه
            <select
              disabled={!editing}
              value={form.result}
              onChange={(e) => setForm({ ...form, result: e.target.value })}
              className={inputCls}
            >
              <option value="">انتخاب نشده</option>
              <option value="Win">Win</option>
              <option value="Loss">Loss</option>
              <option value="BE">BE</option>
              <option value="Invalid">Invalid</option>
            </select>
          </label>
        </div>
        <div className="mt-4 mb-2 text-xs text-muted">دلایل خروج</div>
        <ChipMulti
          readOnly={!editing}
          options={exitReasons}
          values={form.exit_reasons}
          onChange={(exit_reasons) => setForm({ ...form, exit_reasons })}
        />
        <textarea
          disabled={!editing}
          value={form.exit_notes}
          onChange={(e) => setForm({ ...form, exit_notes: e.target.value })}
          placeholder="توضیح خروج"
          className={`mt-3 ${areaCls}`}
        />
      </Section>

      <Section title="د) شواهد و یادداشت">
        <textarea
          disabled={!editing}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="یادداشت فنی"
          className={areaCls}
        />
        {editing && caseData && (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="flex min-w-40 flex-col gap-1 text-xs text-muted">
              تایم‌فریم تصویر
              <input
                value={timeframeNote}
                onChange={(e) => setTimeframeNote(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="cursor-pointer rounded-xl border border-dashed border-line px-4 py-2 text-sm text-muted">
              آپلود تصویر
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = e.target.files
                  if (!files || !caseData) return
                  for (const file of Array.from(files)) {
                    await api.uploadBacktestImage(caseData.id, file, timeframeNote || undefined)
                  }
                  await loadCase(caseData.id)
                  setEditing(true)
                  setTimeframeNote('')
                }}
              />
            </label>
          </div>
        )}
        {editing && isNew && (
          <p className="mt-3 text-xs text-muted">بعد از اولین ذخیره می‌توانید تصویر آپلود کنید.</p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(caseData?.images || []).map((img) => (
            <div key={img.id} className="overflow-hidden rounded-xl border border-line bg-surface-850">
              <img src={img.url || ''} alt={img.original_name} className="h-40 w-full object-cover" />
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="truncate text-muted">{img.timeframe_note || img.original_name}</span>
                {editing && caseData && (
                  <button
                    type="button"
                    className="text-danger"
                    onClick={async () => {
                      await api.deleteBacktestImage(caseData.id, img.id)
                      await loadCase(caseData.id)
                      setEditing(true)
                    }}
                  >
                    حذف
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
