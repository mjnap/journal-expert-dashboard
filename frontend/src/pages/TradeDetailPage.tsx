import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { BEHAVIORAL_MISTAKES } from '../lib/constants'
import { formatDateTime, formatMoney, formatR, journalLabel } from '../lib/format'
import type { ChecklistItem, Journal, Trade } from '../types'

function withExtra(options: string[], extras: string[]) {
  const set = new Set(options)
  extras.forEach((x) => {
    if (x && !set.has(x)) set.add(x)
  })
  return Array.from(set)
}

type FormState = {
  status: 'draft' | 'completed'
  risk_free: boolean | null
  expected_reward: string
  final_expected_reward: string
  entry_reasons: string[]
  entry_notes: string
  exit_reasons: string[]
  exit_notes: string
  emotion_before: string
  energy_level: string
  setup_confidence: string
  entry_motivation: string
  emotion_after: string
  plan_execution_quality: string
  behavioral_mistakes: string[]
  lessons_learned: string
  notes: string
  checklist_item_ids: number[]
}

function fromJournal(j?: Journal | null): FormState {
  return {
    status: (j?.status as 'draft' | 'completed') || 'draft',
    risk_free: j?.risk_free ?? null,
    expected_reward: j?.expected_reward?.toString() ?? '',
    final_expected_reward: j?.final_expected_reward?.toString() ?? '',
    entry_reasons: j?.entry_reasons ?? [],
    entry_notes: j?.entry_notes ?? '',
    exit_reasons: j?.exit_reasons ?? [],
    exit_notes: j?.exit_notes ?? '',
    emotion_before: j?.emotion_before ?? '',
    energy_level: j?.energy_level?.toString() ?? '',
    setup_confidence: j?.setup_confidence?.toString() ?? '',
    entry_motivation: j?.entry_motivation ?? '',
    emotion_after: j?.emotion_after ?? '',
    plan_execution_quality: j?.plan_execution_quality?.toString() ?? '',
    behavioral_mistakes: j?.behavioral_mistakes ?? [],
    lessons_learned: j?.lessons_learned ?? '',
    notes: j?.notes ?? '',
    checklist_item_ids: j?.checklist_item_ids ?? [],
  }
}

function toggleList(list: string[], value: string) {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
}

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
            onClick={() => onChange(toggleList(values, opt))}
            className={`rounded-lg border px-3 py-1.5 text-sm transition ${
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

function hasSavedJournalContent(j?: Journal | null) {
  if (!j) return false
  if (j.status === 'completed') return true
  return Boolean(
    (j.entry_reasons && j.entry_reasons.length) ||
      (j.exit_reasons && j.exit_reasons.length) ||
      (j.behavioral_mistakes && j.behavioral_mistakes.length) ||
      (j.checklist_item_ids && j.checklist_item_ids.length) ||
      j.entry_notes ||
      j.exit_notes ||
      j.emotion_before ||
      j.emotion_after ||
      j.entry_motivation ||
      j.lessons_learned ||
      j.notes ||
      j.risk_free != null ||
      j.expected_reward != null ||
      j.final_expected_reward != null ||
      j.energy_level != null ||
      j.setup_confidence != null ||
      j.plan_execution_quality != null,
  )
}

export function TradeDetailPage() {
  const { id } = useParams()
  const tradeId = Number(id)
  const [trade, setTrade] = useState<Trade | null>(null)
  const [checklist, setChecklist] = useState<ChecklistItem[]>([])
  const [entryReasons, setEntryReasons] = useState<string[]>([])
  const [exitReasons, setExitReasons] = useState<string[]>([])
  const [emotionsBefore, setEmotionsBefore] = useState<string[]>([])
  const [emotionsAfter, setEmotionsAfter] = useState<string[]>([])
  const [entryMotivations, setEntryMotivations] = useState<string[]>([])
  const [form, setForm] = useState<FormState>(fromJournal())
  const [editing, setEditing] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [timeframeNote, setTimeframeNote] = useState('')

  const load = async () => {
    const [t, settings] = await Promise.all([api.getTrade(tradeId), api.getSettings()])
    setTrade(t)
    setChecklist(settings.checklist)
    setEntryReasons(settings.entry_reason.map((i) => i.label))
    setExitReasons(settings.exit_reason.map((i) => i.label))
    setEmotionsBefore(settings.emotion_before.map((i) => i.label))
    setEmotionsAfter(settings.emotion_after.map((i) => i.label))
    setEntryMotivations(settings.entry_motivation.map((i) => i.label))
    setForm(fromJournal(t.journal))
    setEditing(!hasSavedJournalContent(t.journal))
  }

  useEffect(() => {
    if (!Number.isFinite(tradeId)) return
    load().catch((e) => setError(String(e)))
  }, [tradeId])

  const autoFields = useMemo(() => {
    if (!trade) return []
    return [
      ['Symbol', trade.symbol],
      ['حساب', `${trade.account.account_name} (${trade.account.account_number})`],
      ['بروکر', trade.account.broker || '—'],
      ['جهت', trade.direction],
      ['ورود (NY)', formatDateTime(trade.entry_time_ny)],
      ['خروج (NY)', formatDateTime(trade.exit_time_ny)],
      ['نتیجه', trade.result],
      ['Volume', String(trade.volume)],
      ['Net Profit', formatMoney(trade.net_profit)],
      ['Commission', formatMoney(trade.commission)],
      ['Swap', formatMoney(trade.swap)],
      ['Risk Amount', trade.risk_amount == null ? '—' : formatMoney(trade.risk_amount)],
      ['Realized R', formatR(trade.realized_r)],
      ['Position ID', trade.position_id],
    ] as const
  }, [trade])

  const save = async () => {
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const body = {
        status: 'completed' as const,
        risk_free: form.risk_free,
        expected_reward: form.expected_reward === '' ? null : Number(form.expected_reward),
        final_expected_reward:
          form.final_expected_reward === '' ? null : Number(form.final_expected_reward),
        entry_reasons: form.entry_reasons,
        entry_notes: form.entry_notes || null,
        exit_reasons: form.exit_reasons,
        exit_notes: form.exit_notes || null,
        emotion_before: form.emotion_before || null,
        energy_level: form.energy_level === '' ? null : Number(form.energy_level),
        setup_confidence: form.setup_confidence === '' ? null : Number(form.setup_confidence),
        entry_motivation: form.entry_motivation || null,
        emotion_after: form.emotion_after || null,
        plan_execution_quality:
          form.plan_execution_quality === '' ? null : Number(form.plan_execution_quality),
        behavioral_mistakes: form.behavioral_mistakes,
        lessons_learned: form.lessons_learned || null,
        notes: form.notes || null,
        checklist_item_ids: form.checklist_item_ids,
      }
      const updated = await api.updateJournal(tradeId, body)
      setForm(fromJournal(updated))
      setMessage('ژورنال ذخیره شد')
      const refreshed = await api.getTrade(tradeId)
      setTrade(refreshed)
      setEditing(false)
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = async () => {
    await load()
    setEditing(false)
    setMessage('')
  }

  const onUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    try {
      for (const file of Array.from(files)) {
        await api.uploadImage(tradeId, file, timeframeNote || undefined)
      }
      setTimeframeNote('')
      await load()
      setMessage('تصویر(ها) آپلود شد')
    } catch (e) {
      setError(String(e))
    }
  }

  if (!trade) {
    return <div className="text-muted">{error || 'در حال بارگذاری...'}</div>
  }

  const inputCls =
    'rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text disabled:opacity-80 disabled:cursor-default'
  const areaCls =
    'min-h-24 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm disabled:opacity-80 disabled:cursor-default'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/trades" className="text-sm text-muted hover:text-accent">
            ← بازگشت به معاملات
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">
            {trade.symbol} · {trade.direction}
          </h1>
          <p className="mt-1 text-sm text-muted">
            وضعیت ژورنال:{' '}
            <span className={trade.journal_status === 'completed' ? 'text-ok' : 'text-accent-2'}>
              {journalLabel(form.status)}
            </span>
            {!editing ? <span className="text-muted"> · حالت مشاهده</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-xl border border-line bg-surface-800 px-4 py-2 text-sm hover:bg-surface-700"
            >
              ویرایش ژورنال
            </button>
          ) : (
            <>
              {hasSavedJournalContent(trade.journal) && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-xl border border-line px-4 py-2 text-sm text-muted hover:text-text"
                >
                  انصراف
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-surface-950 hover:brightness-110 disabled:opacity-50"
              >
                ذخیره
              </button>
            </>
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

      <Section title="اطلاعات خودکار معامله (فقط خواندنی)">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {autoFields.map(([label, value]) => (
            <div key={label} className="rounded-xl bg-surface-850/80 px-3 py-2">
              <div className="text-xs text-muted">{label}</div>
              <div className="mt-1 text-sm">{value}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="الف) مدیریت معامله">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Risk Free
            <select
              disabled={!editing}
              value={form.risk_free === null ? '' : form.risk_free ? 'yes' : 'no'}
              onChange={(e) =>
                setForm({
                  ...form,
                  risk_free: e.target.value === '' ? null : e.target.value === 'yes',
                })
              }
              className={inputCls}
            >
              <option value="">انتخاب نشده</option>
              <option value="yes">بله</option>
              <option value="no">خیر</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Expected Reward
            <input
              type="number"
              step="any"
              disabled={!editing}
              value={form.expected_reward}
              onChange={(e) => setForm({ ...form, expected_reward: e.target.value })}
              className={inputCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Final Expected Reward
            <input
              type="number"
              step="any"
              disabled={!editing}
              value={form.final_expected_reward}
              onChange={(e) => setForm({ ...form, final_expected_reward: e.target.value })}
              className={inputCls}
            />
          </label>
        </div>
      </Section>

      <Section title="ب) دلایل ورود">
        <ChipMulti
          readOnly={!editing}
          options={withExtra(entryReasons, form.entry_reasons)}
          values={form.entry_reasons}
          onChange={(entry_reasons) => setForm({ ...form, entry_reasons })}
        />
        <textarea
          disabled={!editing}
          value={form.entry_notes}
          onChange={(e) => setForm({ ...form, entry_notes: e.target.value })}
          placeholder="توضیحات ورود"
          className={`mt-4 ${areaCls}`}
        />
      </Section>

      <Section title="ج) دلایل خروج">
        <ChipMulti
          readOnly={!editing}
          options={withExtra(exitReasons, form.exit_reasons)}
          values={form.exit_reasons}
          onChange={(exit_reasons) => setForm({ ...form, exit_reasons })}
        />
        <textarea
          disabled={!editing}
          value={form.exit_notes}
          onChange={(e) => setForm({ ...form, exit_notes: e.target.value })}
          placeholder="توضیحات خروج"
          className={`mt-4 ${areaCls}`}
        />
      </Section>

      <Section title="د) چک‌لیست معاملاتی">
        <div className="grid gap-2 sm:grid-cols-2">
          {(editing ? checklist : checklist.filter((i) => form.checklist_item_ids.includes(i.id))).map(
            (item) => {
              const checked = form.checklist_item_ids.includes(item.id)
              return (
                <label
                  key={item.id}
                  className={`flex items-start gap-3 rounded-xl border border-line bg-surface-850/50 px-3 py-2 text-sm ${
                    editing ? 'cursor-pointer' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!editing}
                    checked={checked}
                    onChange={() =>
                      setForm({
                        ...form,
                        checklist_item_ids: checked
                          ? form.checklist_item_ids.filter((x) => x !== item.id)
                          : [...form.checklist_item_ids, item.id],
                      })
                    }
                    className="mt-1"
                  />
                  <span>{item.label}</span>
                </label>
              )
            },
          )}
          {!editing && form.checklist_item_ids.length === 0 && (
            <div className="text-sm text-muted">—</div>
          )}
        </div>
      </Section>

      <Section title="ه) احساسات قبل از معامله">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-xs text-muted">وضعیت احساسی</div>
            <ChipMulti
              readOnly={!editing}
              options={withExtra(emotionsBefore, form.emotion_before ? [form.emotion_before] : [])}
              values={form.emotion_before ? [form.emotion_before] : []}
              onChange={(vals) => {
                const next = vals.find((v) => v !== form.emotion_before) || ''
                setForm({ ...form, emotion_before: next })
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              انرژی و آمادگی (1-10)
              <input
                type="number"
                min={1}
                max={10}
                disabled={!editing}
                value={form.energy_level}
                onChange={(e) => setForm({ ...form, energy_level: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              اعتماد به ستاپ (1-10)
              <input
                type="number"
                min={1}
                max={10}
                disabled={!editing}
                value={form.setup_confidence}
                onChange={(e) => setForm({ ...form, setup_confidence: e.target.value })}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              انگیزه ورود
              <select
                disabled={!editing}
                value={form.entry_motivation}
                onChange={(e) => setForm({ ...form, entry_motivation: e.target.value })}
                className={inputCls}
              >
                <option value="">انتخاب نشده</option>
                {withExtra(entryMotivations, form.entry_motivation ? [form.entry_motivation] : []).map(
                  (m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
        </div>
      </Section>

      <Section title="و) احساسات بعد از معامله">
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-xs text-muted">احساس بعد از بستن</div>
            <ChipMulti
              readOnly={!editing}
              options={withExtra(emotionsAfter, form.emotion_after ? [form.emotion_after] : [])}
              values={form.emotion_after ? [form.emotion_after] : []}
              onChange={(vals) => {
                const next = vals.find((v) => v !== form.emotion_after) || ''
                setForm({ ...form, emotion_after: next })
              }}
            />
          </div>
          <label className="flex max-w-xs flex-col gap-1 text-xs text-muted">
            کیفیت اجرای پلن (1-10)
            <input
              type="number"
              min={1}
              max={10}
              disabled={!editing}
              value={form.plan_execution_quality}
              onChange={(e) => setForm({ ...form, plan_execution_quality: e.target.value })}
              className={inputCls}
            />
          </label>
          <div>
            <div className="mb-2 text-xs text-muted">اشتباهات رفتاری</div>
            <ChipMulti
              readOnly={!editing}
              options={BEHAVIORAL_MISTAKES}
              values={form.behavioral_mistakes}
              onChange={(behavioral_mistakes) => setForm({ ...form, behavioral_mistakes })}
            />
          </div>
          <textarea
            disabled={!editing}
            value={form.lessons_learned}
            onChange={(e) => setForm({ ...form, lessons_learned: e.target.value })}
            placeholder="درس‌های آموخته‌شده"
            className={areaCls}
          />
        </div>
      </Section>

      <Section title="ز) تصاویر و یادداشت‌ها">
        <textarea
          disabled={!editing}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="یادداشت و توضیحات"
          className={areaCls}
        />
        {editing && (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="flex min-w-40 flex-col gap-1 text-xs text-muted">
              تایم‌فریم / توضیح تصویر
              <input
                value={timeframeNote}
                onChange={(e) => setTimeframeNote(e.target.value)}
                placeholder="مثلاً 15M / 1H"
                className={inputCls}
              />
            </label>
            <label className="cursor-pointer rounded-xl border border-dashed border-line px-4 py-2 text-sm text-muted hover:text-text">
              آپلود تصویر
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => onUpload(e.target.files)}
              />
            </label>
          </div>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {trade.images.map((img) => (
            <div key={img.id} className="overflow-hidden rounded-xl border border-line bg-surface-850">
              <img src={img.url || ''} alt={img.original_name} className="h-40 w-full object-cover" />
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="truncate text-muted">{img.timeframe_note || img.original_name}</span>
                {editing && (
                  <button
                    type="button"
                    className="text-danger"
                    onClick={async () => {
                      await api.deleteImage(tradeId, img.id)
                      await load()
                      setEditing(true)
                    }}
                  >
                    حذف
                  </button>
                )}
              </div>
            </div>
          ))}
          {!trade.images.length && !editing && (
            <div className="text-sm text-muted">تصویری ثبت نشده</div>
          )}
        </div>
      </Section>
    </div>
  )
}
