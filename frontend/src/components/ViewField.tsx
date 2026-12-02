import type { ReactNode } from 'react'

export function ViewField({ label, value }: { label: string; value?: ReactNode }) {
  const empty =
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)

  return (
    <div className="rounded-xl bg-surface-850/80 px-3 py-2">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-sm">{empty ? '—' : value}</div>
    </div>
  )
}

export function ViewChips({ values }: { values: string[] }) {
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
