import type { ReactNode } from 'react'

interface Props {
  label: string
  value: ReactNode
  hint?: string
  tone?: 'default' | 'ok' | 'danger' | 'warn'
}

const tones = {
  default: 'text-text',
  ok: 'text-ok',
  danger: 'text-danger',
  warn: 'text-accent-2',
}

export function StatCard({ label, value, hint, tone = 'default' }: Props) {
  return (
    <div className="rounded-2xl border border-line bg-surface-900/70 p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tracking-tight ${tones[tone]}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-muted">{hint}</div> : null}
    </div>
  )
}
