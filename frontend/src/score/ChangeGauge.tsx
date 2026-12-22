import type { Score } from '../api/client'
import { formatPercent } from '../history/trend'
import { noiseLabel } from '../history/format'
import { gaugeScale } from './gauge'

/**
 * One change on a ruler, centred on no change, with the noise band marked on
 * it. The marker turns red once it has left the band, like the posters: inside
 * it, there's nothing to read into.
 */
export function ChangeGauge({ score, noiseThreshold, from }: { score: Score; noiseThreshold: number; from: string }) {
  const isBaseline = score.status === 'baseline'
  const change = isBaseline ? 0 : score.value
  const { limit, bandLeft, bandRight, marker } = gaugeScale(change, noiseThreshold)
  const clear = score.status === 'increased' || score.status === 'decreased'
  const summary = isBaseline
    ? `Changes smaller than ${noiseLabel(noiseThreshold)} count as noise.`
    : `${formatPercent(change)} from ${from}, ${clear ? 'outside' : 'inside'} the ${noiseLabel(noiseThreshold)} noise band.`

  return (
    <div role="img" aria-label={summary} className="select-none">
      <div className="relative h-20 border-b-2 border-ink">
        <div aria-hidden className="absolute bottom-0 h-10 bg-paper" style={{ left: `${bandLeft}%`, width: `${bandRight - bandLeft}%` }} />
        {/* Scale marks, so the distance can be read without numbers everywhere. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 flex h-4 items-end justify-between">
          {Array.from({ length: 41 }, (_, i) => (
            <span key={i} className={`w-px bg-ink ${i % 10 === 0 ? 'h-4' : 'h-2'}`} />
          ))}
        </div>
        {!isBaseline && (
          <div aria-hidden className="absolute bottom-0 h-full" style={{ left: `${marker}%` }}>
            <span className={`absolute bottom-0 left-0 h-12 w-2.5 -translate-x-1/2 border-2 border-ink ${clear ? 'bg-red' : 'bg-blue'}`} />
            <span className="numeral absolute top-0 left-0 -translate-x-1/2 text-lg font-bold whitespace-nowrap">{formatPercent(change)}</span>
          </div>
        )}
      </div>
      <div aria-hidden className="numeral relative mt-2 flex justify-between text-sm text-muted">
        <span>{formatPercent(-limit)}</span>
        <span className="absolute left-1/2 -translate-x-1/2">Noise band {noiseLabel(noiseThreshold)}</span>
        <span>{formatPercent(limit)}</span>
      </div>
    </div>
  )
}
