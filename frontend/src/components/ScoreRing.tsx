import { cn, gradeTone } from '../lib/utils'

export function ScoreRing({
  score,
  grade,
  size = 132,
  className,
}: {
  score?: number | null
  grade?: string | null
  size?: number
  className?: string
}) {
  const normalized = score === null || score === undefined ? 0 : Math.max(0, Math.min(100, score))
  const stroke = 10
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (normalized / 100) * circumference
  const color =
    normalized >= 90
      ? '#059669'
      : normalized >= 80
        ? '#16a34a'
        : normalized >= 70
          ? '#d97706'
          : normalized >= 60
            ? '#ea580c'
            : '#dc2626'

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="#e2e8f0" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-slate-900">
          {score === null || score === undefined ? '—' : normalized.toFixed(1)}
        </span>
        <span className={cn('mt-1 rounded-full px-2 py-0.5 text-[10px] font-bold', gradeTone(grade))}>
          {grade ?? 'N/A'}
        </span>
      </div>
    </div>
  )
}
