import { useState } from 'react'
import type { Score } from '../api/client'
import { BodyFigure } from '../figure/BodyFigure'
import { bodyChange, bodyNote } from './bodyNote'
import { region, REGIONS, type RegionId } from './regions'

const GROUPS = [
  { title: 'Measured', mark: 'bg-accent', regions: REGIONS.filter((r) => r.measured) },
  { title: 'Not measured yet', mark: 'bg-faint', regions: REGIONS.filter((r) => !r.measured) },
]

/**
 * What V1 measures, on an anatomical figure: shoulders and waist in the accent
 * colour, every other muscle grey. It's an example body whose side delts follow
 * the check-in's change since the baseline.
 */
export function BodyMap({ ratio, score }: { ratio: number; score: Score }) {
  const [selected, setSelected] = useState<RegionId | null>(null)
  const [front, setFront] = useState(true)
  const [failed, setFailed] = useState(false)
  const chosen = selected ? region(selected) : null
  const toggle = (id: RegionId) => setSelected((now) => (now === id ? null : id))

  return (
    <div className="grid gap-x-14 gap-y-8 md:grid-cols-[minmax(0,24rem)_1fr] md:gap-y-6">
      {/* On phones the words come first, so a tap on the figure changes something in view. */}
      <div aria-live="polite" className="min-h-44 max-w-md md:col-start-2 md:min-h-40 md:self-end">
        {chosen ? (
          <div key={chosen.id} className="animate-appear">
            <h3 className="text-xl">{chosen.label}</h3>
            {chosen.measured && (
              <p className="mt-2 text-sm text-muted">
                <span className="numeral text-3xl font-semibold text-accent">{ratio.toFixed(2)}</span> shoulder to waist
              </p>
            )}
            <p className="mt-2 leading-relaxed text-muted">{chosen.detail}</p>
          </div>
        ) : (
          !failed && (
            <div key={front ? 'front' : 'back'} className="animate-appear">
              <h3 className="text-xl">{front ? 'Side delts follow your ratio' : 'Front photo only'}</h3>
              <p className="mt-2 leading-relaxed text-muted">
                {front ? bodyNote(score) : "LiftLens takes front photos only, so nothing on the back is measured yet."}
              </p>
            </div>
          )
        )}
      </div>

      <div className="flex flex-col items-center gap-5 md:col-start-1 md:row-span-2 md:row-start-1">
        {failed ? (
          <p className="rounded-[10px] bg-surface px-5 py-8 leading-relaxed text-muted">
            The figure couldn't be drawn. Your numbers aren't affected. Reload the page to try again.
          </p>
        ) : (
          <BodyFigure
            change={bodyChange(score) ?? 0}
            selected={selected}
            onSelect={toggle}
            front={front}
            onFront={setFront}
            onFail={() => setFailed(true)}
          />
        )}
      </div>

      <div className="max-w-md space-y-6 md:col-start-2">
        {GROUPS.map(({ title, mark, regions }) => (
          <div key={title} role="group" aria-label={title}>
            <p aria-hidden className="flex items-center gap-2 text-sm text-muted">
              <span className={`h-[3px] w-5 rounded-full ${mark}`} /> {title}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {regions.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={selected === r.id}
                  onClick={() => toggle(r.id)}
                  className={`min-h-11 rounded-[10px] border px-4 text-sm font-medium transition-colors ${
                    selected !== r.id
                      ? 'border-line text-muted hover:border-deep hover:text-ink'
                      : r.measured
                        ? 'border-accent bg-accent text-ground'
                        : 'border-ink bg-ink text-ground'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
