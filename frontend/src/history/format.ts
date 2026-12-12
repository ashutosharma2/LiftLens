// Dates and words shared by the screens. Pure, so they're unit-tested.
import type { ScoreStatus } from '../api/client'

/** Neutral words: a rising ratio is "increased", not "better" (docs/scoring.md). */
export const STATUS_LABEL: Record<ScoreStatus, string> = {
  baseline: 'Baseline',
  increased: 'Increased',
  decreased: 'Decreased',
  no_clear_change: 'No clear change',
  flagged: 'Flagged',
}

export function longDate(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function mediumDate(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function shortDate(timestamp: string): string {
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** "today", "yesterday", "3 days ago", "2 weeks ago", counted in calendar days. */
export function daysAgo(timestamp: string, now: Date): string {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.max(0, Math.round((midnight(now) - midnight(new Date(timestamp))) / 86_400_000))
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`
  return `${Math.floor(days / 30)} months ago`
}

export function greeting(now: Date, name: string): string {
  const hour = now.getHours()
  const part = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
  return name ? `${part}, ${name}` : part
}

/** The server's noise threshold as people read it: 0.062 -> "±6.2%". */
export function noiseLabel(threshold: number): string {
  return `±${+(threshold * 100).toFixed(1)}%`
}
