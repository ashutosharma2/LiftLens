import type { Score } from '../api/client'
import { formatPercent } from '../history/trend'
import { noiseLabel } from '../history/format'
import { gaugeScale } from './gauge'

/**
 * One change next to the noise band, centred on no change. The needle swings
 * out from the middle. It only takes the accent colour once it has left the
 * band: inside it, there's nothing to read into.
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
      <div className="relative h-20">
        {/* Scale marks, so the distance can be read without numbers everywhere. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 flex h-3 justify-between">
          {Array.from({ length: 41 }, (_, i) => (
            <span key={i} className={`w-px ${i % 10 === 0 ? 'h-3 bg-faint' : 'h-1.5 self-end bg-line'}`} />
          ))}
        </div>
        <div
          aria-hidden
          className="absolute bottom-0 h-11 origin-center animate-caliper rounded-t-md border-x border-deep/70 bg-deep/20"
          style={{ left: `${bandLeft}%`, width: `${bandRight - bandLeft}%` }}
        />
        <span aria-hidden className="absolute bottom-0 left-1/2 h-11 w-px bg-deep" />
        {!isBaseline && (
          <div aria-hidden className="absolute bottom-0 h-full animate-needle" style={{ left: `${marker}%`, animationDelay: '0.25s' }}>
            <span className={`absolute bottom-0 left-0 h-13 w-0.5 -translate-x-1/2 rounded-full ${clear ? 'bg-accent' : 'bg-ink'}`} />
            <span
              className={`numeral absolute top-0 left-0 -translate-x-1/2 whitespace-nowrap text-base font-semibold ${clear ? 'text-accent' : 'text-ink'}`}
            >
              {formatPercent(change)}
            </span>
          </div>
        )}
      </div>
      <div aria-hidden className="numeral relative mt-2 flex justify-between text-[0.8125rem] tracking-normal text-faint">
        <span>{formatPercent(-limit)}</span>
        <span className="absolute left-1/2 -translate-x-1/2 text-muted">Noise band {noiseLabel(noiseThreshold)}</span>
        <span>{formatPercent(limit)}</span>
      </div>
    </div>
  )
}
