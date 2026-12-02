/** Values like entry_time_ny are already New York wall-clock (no TZ offset). */

function parseNyParts(value: string) {
  const m = String(value).match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  )
  if (!m) return null
  return {
    year: m[1],
    month: m[2],
    day: m[3],
    hour: m[4] ?? '00',
    minute: m[5] ?? '00',
    second: m[6] ?? '00',
  }
}

export function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

/** Gregorian date + NY time, e.g. 2026-11-24 14:30 NY */
export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const p = parseNyParts(value)
  if (!p) return value
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} NY`
}

/** Gregorian date only, e.g. 2026-11-24 */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return '—'
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—'
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const p = parseNyParts(String(value))
  if (!p) return String(value)
  return `${p.year}-${p.month}-${p.day}`
}

const WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

const WEEKDAYS_FA: Record<string, string> = {
  Sunday: 'یکشنبه',
  Monday: 'دوشنبه',
  Tuesday: 'سه‌شنبه',
  Wednesday: 'چهارشنبه',
  Thursday: 'پنجشنبه',
  Friday: 'جمعه',
  Saturday: 'شنبه',
}

/** Weekday from NY wall-clock date (English), e.g. Monday */
export function weekdayFromNy(value: string | null | undefined): string | null {
  if (!value) return null
  const p = parseNyParts(value)
  if (!p) return null
  const d = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)))
  if (Number.isNaN(d.getTime())) return null
  return WEEKDAYS_EN[d.getUTCDay()]
}

/** Persian weekday label from English name or NY datetime string */
export function formatWeekday(value: string | null | undefined): string {
  if (!value) return '—'
  if (WEEKDAYS_FA[value]) return WEEKDAYS_FA[value]
  const derived = weekdayFromNy(value)
  if (derived && WEEKDAYS_FA[derived]) return WEEKDAYS_FA[derived]
  return value
}

/** Session from NY wall-clock time */
export function sessionFromNy(value: string | null | undefined): string | null {
  if (!value) return null
  const p = parseNyParts(value)
  if (!p) return null
  const minutes = Number(p.hour) * 60 + Number(p.minute)
  if (20 * 60 <= minutes && minutes < 24 * 60) return 'Asia'
  if (2 * 60 <= minutes && minutes < 5 * 60) return 'London Open'
  if (7 * 60 <= minutes && minutes < 10 * 60) return 'New York'
  if (10 * 60 <= minutes && minutes < 12 * 60) return 'London Close'
  return null
}

export function formatR(value: number | null | undefined) {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(2)}R`
}

export function journalLabel(status: string) {
  if (status === 'completed') return 'تکمیل‌شده'
  if (status === 'draft') return 'پیش‌نویس'
  return 'ناقص'
}
