import type { CalendarDay, DayQuality } from '../types'

const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] // Sat-first for FA feel; mapping below

const QUALITY_STYLE: Record<string, string> = {
  professional: 'bg-ok/25 border-ok/50 text-ok',
  rest: 'bg-[#3b82f6]/20 border-[#3b82f6]/40 text-[#93c5fd]',
  weak: 'bg-danger/25 border-danger/45 text-danger',
  incomplete: 'bg-accent-2/25 border-accent-2/45 text-accent-2',
  pending: 'bg-surface-700 border-line text-muted',
  empty: 'bg-surface-900/40 border-line/50 text-muted/70',
}

const QUALITY_LABEL: Record<string, string> = {
  professional: 'حرفه‌ای',
  rest: 'استراحت آگاهانه',
  weak: 'ضعیف / خارج از پلن',
  incomplete: 'ژورنال ناقص',
  pending: 'نیاز به مرور',
  empty: 'بدون داده',
}

function toIso(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** JS getDay: 0=Sun ... 6=Sat. Convert to Sat-first index 0..6 */
function satFirstIndex(jsDay: number) {
  return (jsDay + 1) % 7
}

interface Props {
  year: number
  month: number // 1-12
  days: CalendarDay[]
  selectedDate: string
  onSelectDate: (iso: string) => void
  onPrevMonth: () => void
  onNextMonth: () => void
  summary?: Record<string, number>
}

export function MonthCalendar({
  year,
  month,
  days,
  selectedDate,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  summary,
}: Props) {
  const byDate = new Map(days.map((d) => [d.date.slice(0, 10), d]))
  const first = new Date(year, month - 1, 1)
  const startPad = satFirstIndex(first.getDay())
  const daysInMonth = new Date(year, month, 0).getDate()
  const cells: Array<{ iso: string | null; dayNum: number | null; meta?: CalendarDay }> = []

  for (let i = 0; i < startPad; i++) cells.push({ iso: null, dayNum: null })
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toIso(new Date(year, month - 1, d))
    cells.push({ iso, dayNum: d, meta: byDate.get(iso) })
  }
  while (cells.length % 7 !== 0) cells.push({ iso: null, dayNum: null })

  const title = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  )

  return (
    <section className="rounded-2xl border border-line bg-surface-900/70 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">تقویم عملکرد ماه</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevMonth}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-text"
          >
            ماه قبل
          </button>
          <div className="min-w-[140px] text-center text-sm font-medium">{title}</div>
          <button
            type="button"
            onClick={onNextMonth}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-text"
          >
            ماه بعد
          </button>
        </div>
      </div>

      {summary && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          {(
            [
              'professional',
              'rest',
              'weak',
              'incomplete',
              'pending',
            ] as DayQuality[]
          ).map((q) => (
            <span
              key={q}
              className={`rounded-md border px-2 py-1 ${QUALITY_STYLE[q]}`}
            >
              {QUALITY_LABEL[q]}: {summary[q] || 0}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted mb-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell, idx) => {
          if (!cell.iso || cell.dayNum == null) {
            return <div key={`e-${idx}`} className="aspect-square rounded-xl" />
          }
          const quality = cell.meta?.quality || 'empty'
          const selected = cell.iso === selectedDate
          return (
            <button
              key={cell.iso}
              type="button"
              title={`${cell.iso} · ${QUALITY_LABEL[quality] || quality}`}
              onClick={() => onSelectDate(cell.iso!)}
              className={`aspect-square rounded-xl border p-1 text-sm transition ${
                QUALITY_STYLE[quality] || QUALITY_STYLE.empty
              } ${selected ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface-950' : ''}`}
            >
              <div className="font-medium">{cell.dayNum}</div>
              {cell.meta && cell.meta.trade_count > 0 ? (
                <div className="mt-0.5 text-[10px] opacity-80">{cell.meta.trade_count} ت</div>
              ) : null}
            </button>
          )
        })}
      </div>

      <p className="mt-3 text-xs text-muted">
        سبز = حرفه‌ای · آبی = استراحت آگاهانه · قرمز = ضعیف · طلایی = ژورنال ناقص · خاکستری =
        نیاز به مرور
      </p>
    </section>
  )
}
