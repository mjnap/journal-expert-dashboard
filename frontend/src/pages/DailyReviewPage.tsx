import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MonthCalendar } from '../components/MonthCalendar'
import { useAccount } from '../context/AccountContext'
import { api } from '../lib/api'
import { formatDateTime, formatMoney, journalLabel } from '../lib/format'
import type { CalendarDay, DayStats, MonthCalendar as MonthCalendarData } from '../types'

const STRATEGY_OPTIONS = [
  { value: 'full', label: 'کامل طبق استراتژی' },
  { value: 'mostly', label: 'بیشتر طبق استراتژی' },
  { value: 'mixed', label: 'مخلوط' },
  { value: 'off', label: 'خارج از استراتژی' },
]

function todayIso() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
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
  const toggle = (opt: string) =>
    onChange(values.includes(opt) ? values.filter((x) => x !== opt) : [...values, opt])

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = values.includes(opt)
        return (
          <button
            key={opt}
            type="button"
            onClick={() => toggle(opt)}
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

function statusBanner(stats: DayStats) {
  if (stats.journal_status === 'no_trades') {
    return {
      className: 'border-line bg-surface-850 text-muted',
      text: 'امروز معامله‌ای ثبت نشده است',
    }
  }
  if (stats.journal_status === 'all_done') {
    return {
      className: 'border-ok/40 bg-ok/10 text-ok',
      text: 'همه معاملات امروز ژورنال شده‌اند',
    }
  }
  return {
    className: 'border-accent-2/40 bg-accent-2/10 text-accent-2',
    text: `${stats.incomplete_journals} معامله هنوز ژورنال ناقص دارد`,
  }
}

function parseYearMonth(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return { year: y, month: m }
}

export function DailyReviewPage() {
  const { accountId, accounts } = useAccount()
  const [reviewDate, setReviewDate] = useState(todayIso)
  const initialYm = parseYearMonth(todayIso())
  const [calYear, setCalYear] = useState(initialYm.year)
  const [calMonth, setCalMonth] = useState(initialYm.month)
  const [calendar, setCalendar] = useState<MonthCalendarData | null>(null)
  const [stats, setStats] = useState<DayStats | null>(null)
  const [traded, setTraded] = useState<'' | 'yes' | 'no'>('')
  const [noTradeReasons, setNoTradeReasons] = useState<string[]>([])
  const [noTradeNotes, setNoTradeNotes] = useState('')
  const [strategyAdherence, setStrategyAdherence] = useState('')
  const [disciplineScore, setDisciplineScore] = useState('')
  const [dayFeeling, setDayFeeling] = useState('')
  const [notes, setNotes] = useState('')
  const [noTradeOptions, setNoTradeOptions] = useState<string[]>([])
  const [feelingOptions, setFeelingOptions] = useState<string[]>([])
  const [editing, setEditing] = useState(true)
  const [hasSavedReview, setHasSavedReview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [calendarTick, setCalendarTick] = useState(0)

  const accountLabel = useMemo(() => {
    const a = accounts.find((x) => String(x.id) === accountId)
    if (!a) return ''
    return a.account_name || a.account_number
  }, [accounts, accountId])

  const loadCalendar = async (year: number, month: number, acc: string) => {
    const data = await api.getDailyCalendar(year, month, acc)
    setCalendar(data)
  }

  useEffect(() => {
    api.getSettings().then((s) => {
      setNoTradeOptions(s.no_trade_reason?.map((i) => i.label) || [])
      setFeelingOptions(s.day_feeling?.map((i) => i.label) || [])
    })
  }, [])

  useEffect(() => {
    if (!accountId) {
      setCalendar(null)
      return
    }
    loadCalendar(calYear, calMonth, accountId).catch((e) => setError(String(e)))
  }, [accountId, calYear, calMonth, calendarTick])

  useEffect(() => {
    if (!accountId) {
      setStats(null)
      return
    }
    setError('')
    api
      .getDailyReview(reviewDate, accountId)
      .then((res) => {
        setStats(res.stats)
        const r = res.review
        const saved = Boolean(r.id)
        setHasSavedReview(saved)
        setEditing(!saved)
        setTraded(r.traded === true ? 'yes' : r.traded === false ? 'no' : '')
        setNoTradeReasons(r.no_trade_reasons || [])
        setNoTradeNotes(r.no_trade_notes || '')
        setStrategyAdherence(r.strategy_adherence || '')
        setDisciplineScore(r.discipline_score?.toString() || '')
        setDayFeeling(r.day_feeling || '')
        setNotes(r.notes || '')
      })
      .catch((e) => setError(String(e)))
  }, [accountId, reviewDate])

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth - 1 + delta, 1)
    setCalYear(d.getFullYear())
    setCalMonth(d.getMonth() + 1)
  }

  const selectDate = (iso: string) => {
    setReviewDate(iso)
    const ym = parseYearMonth(iso)
    setCalYear(ym.year)
    setCalMonth(ym.month)
  }

  const save = async () => {
    if (!accountId) return
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const body = {
        traded: traded === '' ? null : traded === 'yes',
        no_trade_reasons: traded === 'no' ? noTradeReasons : [],
        no_trade_notes: traded === 'no' ? noTradeNotes || null : null,
        strategy_adherence: traded === 'yes' ? strategyAdherence || null : null,
        discipline_score: disciplineScore === '' ? null : Number(disciplineScore),
        day_feeling: dayFeeling || null,
        notes: notes || null,
      }
      const res = await api.saveDailyReview(reviewDate, accountId, body)
      setStats(res.stats)
      setHasSavedReview(Boolean(res.review.id))
      setEditing(false)
      setCalendarTick((x) => x + 1)
      setMessage('مرور روز ذخیره شد')
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = () => {
    if (!accountId) return
    api.getDailyReview(reviewDate, accountId).then((res) => {
      const r = res.review
      setTraded(r.traded === true ? 'yes' : r.traded === false ? 'no' : '')
      setNoTradeReasons(r.no_trade_reasons || [])
      setNoTradeNotes(r.no_trade_notes || '')
      setStrategyAdherence(r.strategy_adherence || '')
      setDisciplineScore(r.discipline_score?.toString() || '')
      setDayFeeling(r.day_feeling || '')
      setNotes(r.notes || '')
      setEditing(false)
      setMessage('')
    })
  }

  const strategyLabel =
    STRATEGY_OPTIONS.find((o) => o.value === strategyAdherence)?.label || strategyAdherence || '—'

  if (!accountId) {
    return (
      <div className="rounded-2xl border border-accent-2/40 bg-accent-2/10 px-4 py-6 text-sm text-accent-2">
        برای مرور روزانه، ابتدا از نوار بالا یک حساب معاملاتی مشخص انتخاب کنید.
      </div>
    )
  }

  const banner = stats ? statusBanner(stats) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">مرور روزانه</h1>
          <p className="mt-1 text-sm text-muted">
            ارزیابی نظم و کیفیت روز معاملاتی · حساب: {accountLabel}
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs text-muted">
          تاریخ (میلادی · خروج NY)
          <input
            type="date"
            value={reviewDate}
            onChange={(e) => setReviewDate(e.target.value)}
            className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
          />
        </label>
      </div>

      {message ? (
        <div className="rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">{message}</div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <MonthCalendar
        year={calYear}
        month={calMonth}
        days={(calendar?.days || []) as CalendarDay[]}
        selectedDate={reviewDate}
        summary={calendar?.summary}
        onSelectDate={selectDate}
        onPrevMonth={() => shiftMonth(-1)}
        onNextMonth={() => shiftMonth(1)}
      />

      {stats && (
        <>
          {banner && (
            <div className={`rounded-xl border px-4 py-3 text-sm ${banner.className}`}>
              {banner.text}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
              <div className="text-xs text-muted">معاملات روز</div>
              <div className="mt-2 text-2xl font-semibold">{stats.trade_count}</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
              <div className="text-xs text-muted">برنده / بازنده</div>
              <div className="mt-2 text-2xl font-semibold">
                <span className="text-ok">{stats.wins}</span>
                <span className="text-muted"> / </span>
                <span className="text-danger">{stats.losses}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
              <div className="text-xs text-muted">Net P/L</div>
              <div
                className={`mt-2 text-2xl font-semibold ${
                  stats.net_profit >= 0 ? 'text-ok' : 'text-danger'
                }`}
              >
                {formatMoney(stats.net_profit)}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
              <div className="text-xs text-muted">ژورنال تکمیل‌شده</div>
              <div className="mt-2 text-2xl font-semibold">
                {stats.completed_journals}
                <span className="text-base text-muted"> / {stats.trade_count}</span>
              </div>
            </div>
          </div>

          {stats.incomplete_trades.length > 0 && (
            <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
              <h2 className="mb-3 font-medium">معاملات ناقص امروز</h2>
              <div className="space-y-2">
                {stats.incomplete_trades.map((t) => (
                  <Link
                    key={t.id}
                    to={`/trades/${t.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-850/60 px-3 py-2 text-sm hover:border-accent"
                  >
                    <span>
                      {t.symbol} · {t.direction} · {formatDateTime(t.exit_time_ny)}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className={t.net_profit >= 0 ? 'text-ok' : 'text-danger'}>
                        {formatMoney(t.net_profit)}
                      </span>
                      <span className="text-accent-2">{journalLabel(t.journal_status)}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <section className="space-y-5 rounded-2xl border border-line bg-surface-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">نظر شما درباره این روز</h2>
            <p className="mt-1 text-xs text-muted">
              {editing ? 'حالت ویرایش' : 'حالت مشاهده'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!editing ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-xl border border-line bg-surface-800 px-4 py-2 text-sm hover:bg-surface-700"
              >
                ویرایش مرور روز
              </button>
            ) : (
              <>
                {hasSavedReview && (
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
                  className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-surface-950 hover:brightness-110 disabled:opacity-50"
                >
                  ذخیره مرور روز
                </button>
              </>
            )}
          </div>
        </div>

        <div>
          <div className="mb-2 text-xs text-muted">آیا امروز معامله کردم؟</div>
          {editing ? (
            <div className="flex flex-wrap gap-2">
              {[
                { v: 'yes', label: 'بله' },
                { v: 'no', label: 'خیر' },
              ].map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => setTraded(opt.v as 'yes' | 'no')}
                  className={`rounded-lg border px-4 py-2 text-sm ${
                    traded === opt.v
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line text-muted hover:text-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-sm">{traded === 'yes' ? 'بله' : traded === 'no' ? 'خیر' : '—'}</div>
          )}
        </div>

        {traded === 'no' && (
          <div className="space-y-3">
            <div>
              <div className="mb-2 text-xs text-muted">دلیل عدم معامله</div>
              <ChipMulti
                readOnly={!editing}
                options={noTradeOptions}
                values={noTradeReasons}
                onChange={setNoTradeReasons}
              />
            </div>
            {editing ? (
              <textarea
                value={noTradeNotes}
                onChange={(e) => setNoTradeNotes(e.target.value)}
                placeholder="توضیح بیشتر..."
                className="min-h-20 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm"
              />
            ) : (
              <div className="rounded-xl bg-surface-850/80 px-3 py-2 text-sm">
                {noTradeNotes || '—'}
              </div>
            )}
          </div>
        )}

        {traded === 'yes' && (
          <div>
            <div className="mb-2 text-xs text-muted">پایبندی به استراتژی امروز</div>
            {editing ? (
              <div className="flex flex-wrap gap-2">
                {STRATEGY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStrategyAdherence(opt.value)}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${
                      strategyAdherence === opt.value
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line text-muted hover:text-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-sm">{strategyLabel}</div>
            )}
          </div>
        )}

        <div>
          <div className="mb-2 text-xs text-muted">نمره نظم / دیسیپلین (1-10)</div>
          {editing ? (
            <input
              type="number"
              min={1}
              max={10}
              value={disciplineScore}
              onChange={(e) => setDisciplineScore(e.target.value)}
              className="max-w-xs rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
            />
          ) : (
            <div className="text-sm">{disciplineScore || '—'}</div>
          )}
        </div>

        <div>
          <div className="mb-2 text-xs text-muted">حس کلی روز</div>
          <ChipMulti
            readOnly={!editing}
            options={feelingOptions}
            values={dayFeeling ? [dayFeeling] : []}
            onChange={(vals) => {
              const next = vals.find((v) => v !== dayFeeling) || ''
              setDayFeeling(next)
            }}
          />
        </div>

        <div>
          <div className="mb-2 text-xs text-muted">یادداشت روز</div>
          {editing ? (
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="یادداشت روز..."
              className="min-h-28 w-full rounded-xl border border-line bg-surface-850 px-3 py-2 text-sm"
            />
          ) : (
            <div className="whitespace-pre-wrap rounded-xl bg-surface-850/80 px-3 py-2 text-sm">
              {notes || '—'}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
