// What a check-in says, in plain words. Every verdict is the server's: these
// only put its status and percentage into a sentence.
import type { History, HistoryItem } from '../api/client'
import { baselineOf } from './report'

/** "October 12", with the year when it isn't the year of the check-in being described. */
function dateOf(timestamp: string, item: HistoryItem): string {
  const sameYear = new Date(timestamp).getFullYear() === new Date(item.timestamp).getFullYear()
  return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
}

const percent = (value: number) => `${Math.abs(value).toFixed(1)}%`

/** A headline and the sentence under it. Only ever about the change since the baseline. */
export function verdict(history: History, item: HistoryItem): { headline: string; detail: string } {
  const { status, value, explanation } = item.score
  const ratio = `Your shoulders are ${item.shoulderToWaist.toFixed(2)} times as wide as your waist`
  const noise = `${+(history.noiseThreshold * 100).toFixed(1)}%`
  const baseline = baselineOf(history, item)
  const then = baseline ? dateOf(baseline.timestamp, item) : 'your baseline'

  switch (status) {
    case 'flagged':
      return { headline: "This one isn't counted", detail: explanation }
    case 'baseline':
      return {
        headline: 'This is your baseline',
        detail: `${ratio}. Later check-ins are compared with this one. Repeat photos of the same body vary by about ${noise}, so only a bigger difference counts as a change.`,
      }
    case 'no_clear_change': {
      const same = percent(value) === '0.0%'
      const difference = same ? `the same as on ${then}` : `${percent(value)} ${value > 0 ? 'more' : 'less'} than on ${then}`
      const why = same ? '' : ` Repeat photos of the same body vary by about ${noise}, so that's too small to count.`
      return { headline: `No clear change since ${then}`, detail: `${ratio}, ${difference}.${why}` }
    }
    default:
      return {
        headline: `${value > 0 ? 'Up' : 'Down'} ${percent(value)} since ${then}`,
        detail: `${ratio}. Repeat photos of the same body vary by about ${noise}, so this counts as a change.`,
      }
  }
}

/** The few words under a small poster. */
export function caption(history: History, item: HistoryItem): string {
  if (item.methodVersion !== history.currentMethodVersion) return 'Earlier measuring method'
  const { status, value } = item.score
  if (status === 'flagged') return 'Not counted'
  if (status === 'baseline') return 'Baseline'
  if (status === 'no_clear_change') return 'No clear change'
  return `${value > 0 ? 'Up' : 'Down'} ${percent(value)}`
}
