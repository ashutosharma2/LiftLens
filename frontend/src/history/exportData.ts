// The user's own data as files, built in the browser from what the API returned.
import type { History } from '../api/client'

const COLUMNS = ['timestamp', 'shoulder_to_waist', 'status', 'change_vs_baseline_percent', 'change_vs_previous_percent', 'shoulder_check', 'method']

/** One line per check-in. Empty where the server gave no change (baselines and flagged check-ins). */
export function toCsv(history: History): string {
  const rows = history.measurements.map((m) => {
    const scored = m.score.status !== 'flagged' && m.score.status !== 'baseline'
    return [
      m.timestamp,
      String(m.shoulderToWaist),
      m.score.status,
      scored ? String(m.score.value) : '',
      m.sinceLast ? String(m.sinceLast.value) : '',
      m.shoulderCheck,
      m.methodVersion,
    ]
  })
  return [COLUMNS, ...rows].map((row) => row.join(',')).join('\n') + '\n'
}

export function toJson(history: History): string {
  return JSON.stringify(history, null, 2) + '\n'
}

/** Saves text as a file on this device. Nothing is uploaded. */
export function download(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Freed after the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
