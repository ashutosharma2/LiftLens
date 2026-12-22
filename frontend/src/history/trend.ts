// Display helpers for the History screen. All scoring (percent changes, the
// noise rule) happens on the server; these only select and format its results.
import type { History, HistoryItem } from '../api/client'

/**
 * Check-ins measured with the current method. Earlier methods are different
 * rulers, so they stay in the list but out of trends (ADR-007).
 */
export function currentMethodItems(history: History): HistoryItem[] {
  return history.measurements.filter((item) => item.methodVersion === history.currentMethodVersion)
}

/** Check-ins that count for trends: everything except flagged check-ins, oldest first. */
export function scoredItems(measurements: HistoryItem[]): HistoryItem[] {
  return measurements.filter((item) => item.score.status !== 'flagged')
}

/** "+3.1%" or "-2.4%" from a percent value, rounded for reading only. */
export function formatPercent(percent: number): string {
  return `${percent > 0 ? '+' : ''}${percent.toFixed(1)}%`
}
