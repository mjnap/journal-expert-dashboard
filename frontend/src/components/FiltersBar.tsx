import type { Filters } from '../types'

interface Props {
  filters: Filters
  symbols: string[]
  onChange: (next: Filters) => void
  onExport?: (format: 'csv' | 'xlsx') => void
}

export function FiltersBar({ filters, symbols, onChange, onExport }: Props) {
  const set = (key: keyof Filters, value: string) => onChange({ ...filters, [key]: value })

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface-900/70 p-4">
      <label className="flex min-w-40 flex-col gap-1 text-xs text-muted">
        از تاریخ
        <input
          type="date"
          value={filters.date_from}
          onChange={(e) => set('date_from', e.target.value)}
          className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
        />
      </label>
      <label className="flex min-w-40 flex-col gap-1 text-xs text-muted">
        تا تاریخ
        <input
          type="date"
          value={filters.date_to}
          onChange={(e) => set('date_to', e.target.value)}
          className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
        />
      </label>
      <label className="flex min-w-36 flex-col gap-1 text-xs text-muted">
        نماد
        <select
          value={filters.symbol}
          onChange={(e) => set('symbol', e.target.value)}
          className="rounded-lg border border-line bg-surface-850 px-3 py-2 text-sm text-text"
        >
          <option value="">همه نمادها</option>
          {symbols.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      {onExport && (
        <div className="ms-auto flex gap-2">
          <button
            type="button"
            onClick={() => onExport('csv')}
            className="rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-text"
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => onExport('xlsx')}
            className="rounded-lg border border-line bg-surface-800 px-3 py-2 text-sm text-text hover:bg-surface-700"
          >
            Excel
          </button>
        </div>
      )}
    </div>
  )
}
