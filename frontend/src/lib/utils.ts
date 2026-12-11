import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { Severity } from '../types'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

export function formatDate(value?: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function relativeTime(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value).getTime()
  const seconds = Math.round((date - Date.now()) / 1000)
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
  ]
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size || unit === 'second') {
      return formatter.format(Math.round(seconds / size), unit)
    }
  }
  return '—'
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`
}

export function titleCase(value?: string | null): string {
  if (!value) return '—'
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function severityOrder(severity: Severity): number {
  return { critical: 0, high: 1, medium: 2, low: 3, info: 4 }[severity] ?? 5
}

export function scoreTone(score?: number | null): string {
  if (score === null || score === undefined) return 'text-slate-400'
  if (score >= 90) return 'text-emerald-600'
  if (score >= 80) return 'text-green-600'
  if (score >= 70) return 'text-amber-600'
  if (score >= 60) return 'text-orange-600'
  return 'text-red-600'
}

export function scoreBg(score?: number | null): string {
  if (score === null || score === undefined) return 'bg-slate-100 text-slate-500'
  if (score >= 90) return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
  if (score >= 80) return 'bg-green-50 text-green-700 ring-green-600/20'
  if (score >= 70) return 'bg-amber-50 text-amber-700 ring-amber-600/20'
  if (score >= 60) return 'bg-orange-50 text-orange-700 ring-orange-600/20'
  return 'bg-red-50 text-red-700 ring-red-600/20'
}

export const severityStyles: Record<Severity, string> = {
  critical: 'bg-red-100 text-red-800 ring-red-600/20',
  high: 'bg-orange-100 text-orange-800 ring-orange-600/20',
  medium: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  low: 'bg-blue-100 text-blue-800 ring-blue-600/20',
  info: 'bg-slate-100 text-slate-700 ring-slate-500/20',
}

export const statusStyles: Record<string, string> = {
  queued: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  paused: 'bg-amber-100 text-amber-700 ring-amber-600/20',
  running: 'bg-blue-100 text-blue-700 ring-blue-600/20',
  completed: 'bg-emerald-100 text-emerald-700 ring-emerald-600/20',
  failed: 'bg-red-100 text-red-700 ring-red-600/20',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  open: 'bg-red-100 text-red-700 ring-red-600/20',
  under_review: 'bg-amber-100 text-amber-700 ring-amber-600/20',
  in_progress: 'bg-blue-100 text-blue-700 ring-blue-600/20',
  fixed: 'bg-emerald-100 text-emerald-700 ring-emerald-600/20',
  accepted_risk: 'bg-purple-100 text-purple-700 ring-purple-600/20',
  false_positive: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  active: 'bg-emerald-100 text-emerald-700 ring-emerald-600/20',
  suspended: 'bg-red-100 text-red-700 ring-red-600/20',
}

export const moduleLabels: Record<string, string> = {
  ssl: 'TLS / SSL',
  headers: 'Security headers',
  configuration: 'Configuration',
  dependencies: 'Dependencies',
  vulnerabilities: 'Web vulnerabilities',
  dns: 'DNS & email',
}

export function gradeTone(grade?: string | null): string {
  if (!grade) return 'bg-slate-100 text-slate-500'
  if (grade.startsWith('A')) return 'bg-emerald-500 text-white'
  if (grade.startsWith('B')) return 'bg-green-500 text-white'
  if (grade.startsWith('C')) return 'bg-amber-500 text-white'
  if (grade.startsWith('D')) return 'bg-orange-500 text-white'
  return 'bg-red-500 text-white'
}

export function percent(used: number, limit: number): number {
  if (!Number.isFinite(limit) || limit <= 0) return 0
  return Math.min(100, Math.round((used / limit) * 100))
}
