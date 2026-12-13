// Finding and comparing check-ins. Every verdict here comes from the server:
// the browser never works out a change itself (docs/scoring.md).
import type { History, HistoryItem, Score } from '../api/client'
import { currentMethodItems, scoredItems } from './trend'

/**
 * Check-ins are numbered from 1, oldest first. Nothing can be deleted or
 * inserted, so a number always means the same check-in. Addresses use it
 * instead of the timestamp, whose dot would read as a file name (ADR-011).
 */
export function checkInNumber(history: History, item: HistoryItem): number {
  return history.measurements.indexOf(item) + 1
}

export function checkInAt(history: History, number: string | undefined): HistoryItem | null {
  return /^[1-9]\d*$/.test(number ?? '') ? (history.measurements[Number(number) - 1] ?? null) : null
}

/** The ok check-in of the same method before this one: what `sinceLast` compares with. */
export function previousScored(history: History, item: HistoryItem): HistoryItem | null {
  if (item.score.status === 'flagged') return null
  const before = scoredItems(history.measurements).filter(
    (other) => other.methodVersion === item.methodVersion && other.timestamp < item.timestamp,
  )
  return before.at(-1) ?? null
}

/** The baseline of this check-in's own measuring method. */
export function baselineOf(history: History, item: HistoryItem): HistoryItem | null {
  return history.measurements.find((other) => other.isBaseline && other.methodVersion === item.methodVersion) ?? null
}

/** Check-ins that can be compared with each other: current method, not flagged, oldest first. */
export function comparable(history: History): HistoryItem[] {
  return scoredItems(currentMethodItems(history))
}

/**
 * The server's score for the change between two check-ins, when it has one. It
 * scores each check-in against the baseline and against the one before it; any
 * other pair has no score, and null says so.
 */
export function scoreBetween(history: History, from: HistoryItem, to: HistoryItem): Score | null {
  if (from === to) return null
  if (baselineOf(history, to) === from) return to.score
  if (previousScored(history, to) === from) return to.sinceLast
  return null
}

const INPUT_LABEL: Record<string, string> = {
  shoulder_to_waist: 'This check-in',
  current: 'This check-in',
  baseline: 'Baseline',
  previous: 'Previous check-in',
  noise_threshold: 'Noise band',
}

/** A score's inputs as label and value, precise enough to redo the sum by hand. */
export function inputRows(score: Score): { label: string; value: string }[] {
  return Object.entries(score.inputs).map(([name, value]) => ({
    label: INPUT_LABEL[name] ?? name.replaceAll('_', ' '),
    value: name === 'noise_threshold' ? `±${+(value * 100).toFixed(1)}%` : value.toFixed(4),
  }))
}
