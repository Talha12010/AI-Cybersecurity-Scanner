import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatDate,
  percent,
  scoreBg,
  scoreTone,
  severityOrder,
  severityStyles,
  titleCase,
} from './utils'

describe('utils', () => {
  it('formats dates and missing values', () => {
    expect(formatDate(null)).toBe('—')
    expect(formatDate('2026-01-15T00:00:00Z')).toMatch(/2026/)
  })

  it('formats byte sizes', () => {
    expect(formatBytes(null)).toBe('—')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
  })

  it('converts snake_case labels to title case', () => {
    expect(titleCase('under_review')).toBe('Under Review')
    expect(titleCase('super-admin')).toBe('Super Admin')
    expect(titleCase(null)).toBe('—')
  })

  it('orders severities by risk', () => {
    expect(severityOrder('critical')).toBe(0)
    expect(severityOrder('info')).toBe(4)
    expect(severityStyles.critical).toContain('text-red')
  })

  it('maps scores to tones', () => {
    expect(scoreTone(95)).toContain('emerald')
    expect(scoreTone(72)).toContain('amber')
    expect(scoreTone(30)).toContain('red')
    expect(scoreTone(null)).toContain('slate')
    expect(scoreBg(85)).toContain('green')
  })

  it('calculates bounded percentages', () => {
    expect(percent(5, 10)).toBe(50)
    expect(percent(15, 10)).toBe(100)
    expect(percent(1, 0)).toBe(0)
    expect(percent(1, -1)).toBe(0)
  })
})
