// Made-up check-ins for the dev-only preview page and for tests. Never part of
// the production build. Scores follow the server's rules (backend/scoring).
import type { History, HistoryItem, Score } from '../api/client'

const METHOD = '2026-10-posemask-v2'
const EARLIER = '2026-10-posemask-v1'
const NOISE = 0.062

function change(current: number, reference: number, since: string, label: string): Score {
  const fraction = (current - reference) / reference
  const percent = fraction * 100
  const numbers = `(${reference.toFixed(2)} → ${current.toFixed(2)})`
  const status = Math.abs(fraction) < NOISE ? 'no_clear_change' : fraction > 0 ? 'increased' : 'decreased'
  const explanation =
    status === 'no_clear_change'
      ? `Your shoulder-to-waist ratio changed ${percent > 0 ? '+' : ''}${percent.toFixed(1)}% since ${since} ${numbers}, within the ±6.2% measurement noise, so there's no clear change yet.`
      : `Your shoulder-to-waist ratio ${fraction > 0 ? 'rose' : 'fell'} ${Math.abs(percent).toFixed(1)}% since ${since} ${numbers}.`
  return {
    name: `shoulder_to_waist_change_${label}`,
    value: percent,
    status,
    formula: `(current - ${label}) / ${label} × 100`,
    inputs: { current, [label]: reference, noise_threshold: NOISE },
    explanation,
  }
}

type Row = [daysAgo: number, ratio: number, kind?: 'flagged' | 'off-pose' | 'earlier']

export function sampleHistory(rows: Row[], now = new Date()): History {
  const measurements: HistoryItem[] = []
  for (const [daysAgo, ratio, kind] of rows) {
    const methodVersion = kind === 'earlier' ? EARLIER : METHOD
    const scored = measurements.filter((m) => m.methodVersion === methodVersion && m.score.status !== 'flagged')
    const base = { name: 'shoulder_to_waist', value: ratio, inputs: { shoulder_to_waist: ratio } }
    const score: Score =
      kind === 'flagged'
        ? {
            ...base,
            status: 'flagged',
            formula: 'not scored: shoulder outline failed the plausibility check',
            explanation: "This check-in was flagged (your arms may be in the shoulder outline), so it isn't used for progress.",
          }
        : kind === 'off-pose'
          ? {
              ...base,
              status: 'flagged',
              formula: "not scored: a photo's arm angle is more than 2.8° from the baseline's",
              explanation:
                "This check-in was flagged (in one photo your arms were at 14.5°, 4.3° from your baseline's 10.2°), so it isn't used for progress.",
            }
          : scored.length === 0
          ? {
              ...base,
              status: 'baseline',
              formula: 'shoulder_width / waist_width (both edge to edge)',
              explanation: `Your shoulders are ${ratio.toFixed(2)}× as wide as your waist.`,
            }
          : change(ratio, scored[0].shoulderToWaist, 'your first check-in', 'baseline')
    measurements.push({
      timestamp: new Date(now.getTime() - daysAgo * 86_400_000 - 3_600_000).toISOString(),
      shoulderToWaist: ratio,
      shoulderCheck: kind === 'flagged' ? 'too_wide' : 'ok',
      methodVersion,
      isBaseline: score.status === 'baseline',
      score,
      sinceLast:
        kind === 'flagged' || kind === 'off-pose' || scored.length === 0
          ? null
          : change(ratio, scored.at(-1)!.shoulderToWaist, 'your previous check-in', 'previous'),
    })
  }
  const currentMethodVersion = measurements.at(-1)?.methodVersion ?? null
  const baseline = measurements.find((m) => m.isBaseline && m.methodVersion === currentMethodVersion)
  return {
    currentMethodVersion,
    baselineTimestamp: baseline?.timestamp ?? null,
    baselineArmAngleDeg: baseline ? 10.2 : null,
    noiseThreshold: NOISE,
    measurements,
  }
}

/** The histories worth looking at while designing. */
export const SAMPLES: Record<string, Row[]> = {
  full: [
    [96, 1.784, 'earlier'],
    [70, 1.6043],
    [63, 1.6188],
    [55, 1.5912],
    [48, 2.041, 'flagged'],
    [41, 1.6421],
    [33, 1.6605],
    [24, 1.6512],
    [17, 1.6934],
    [10, 1.7102],
    [3, 1.7236],
  ],
  first: [[1, 1.6104]],
  empty: [],
  flagged: [
    [21, 1.6043],
    [14, 1.6188],
    [2, 2.041, 'flagged'],
  ],
  offpose: [
    [21, 1.6043],
    [14, 1.6188],
    [2, 1.7102, 'off-pose'],
  ],
  steady: [
    [28, 1.6104],
    [14, 1.6302],
    [0, 1.6188],
  ],
}
