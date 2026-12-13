// How a check-in shows on the example body, in numbers and in words. The change
// comes from the server's score; nothing is worked out again here.
import type { Score } from '../api/client'
import { MAX_CHANGE, MIN_CHANGE } from '../figure/bodyModel'

/** Percent change since the baseline to draw, or null when there's nothing to compare with. */
export function bodyChange(score: Score): number | null {
  if (score.status === 'flagged') return null
  return score.status === 'baseline' ? 0 : score.value
}

/** What the figure's shoulders are showing, so nobody reads the example body as their own. */
export function bodyNote(score: Score): string {
  const change = bodyChange(score)
  if (change === null) return "This is an example body, not yours. A flagged check-in isn't compared, so it keeps its usual size."
  if (score.status === 'baseline') {
    return 'This is an example body, not yours. In later check-ins its side delts grow or shrink by the same percentage as your ratio.'
  }
  const size = Math.abs(change).toFixed(1)
  if (size === '0.0') return 'This is an example body, not yours. Your ratio is the same as at your baseline, so its shoulders are too.'

  const wider = change > 0 ? 'wider' : 'narrower'
  const most = change > 0 ? MAX_CHANGE : -MIN_CHANGE
  const noise = score.status === 'no_clear_change' ? ' That is inside the noise band.' : ''
  if (Math.abs(change) > most) {
    return `This is an example body, not yours. Your ratio changed ${size}%, more than it can show, so its shoulders stop at ${Math.floor(most)}% ${wider}.`
  }
  return `This is an example body, not yours. Its shoulders are drawn ${size}% ${wider} than at your baseline, the same change as your ratio, and its waist stays put.${noise}`
}
