import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

export function Progress({
  value,
  className,
  tone = 'brand',
}: {
  value: number
  className?: string
  tone?: 'brand' | 'red' | 'amber' | 'emerald'
}) {
  const tones = {
    brand: 'bg-brand-600',
    red: 'bg-red-500',
    amber: 'bg-amber-500',
    emerald: 'bg-emerald-500',
  }
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-100', className)}>
      <div
        className={cn('h-full rounded-full transition-all', tones[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  tone?: 'info' | 'warning' | 'danger' | 'success'
  title?: string
}) {
  const tones = {
    info: 'border-blue-200 bg-blue-50 text-blue-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    danger: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  }
  return (
    <div className={cn('rounded-lg border px-4 py-3 text-sm', tones[tone], className)} {...props}>
      {title ? <p className="font-semibold">{title}</p> : null}
      {children}
    </div>
  )
}
