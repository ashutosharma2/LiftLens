import { useState } from 'react'
import type { Score } from '../api/client'
import { BodyFigure } from '../figure/BodyFigure'
import { bodyChange, bodyNote } from './bodyNote'
import { region, REGIONS, type RegionId } from './regions'

const GROUPS = [
  { title: 'Measured', mark: 'bg-blue', regions: REGIONS.filter((r) => r.measured) },
  { title: 'Not measured yet', mark: 'bg-edge', regions: REGIONS.filter((r) => !r.measured) },
]

/**
 * What V1 measures, on an anatomical figure: shoulders and waist in blue,
 * every other muscle plain. It's an example body whose side delts follow
 * the check-in's change since the baseline.
 */
export function BodyMap({ ratio, score }: { ratio: number; score: Score }) {
  const [selected, setSelected] = useState<RegionId | null>(null)
  const [front, setFront] = useState(true)
  const [failed, setFailed] = useState(false)
  const chosen = selected ? region(selected) : null
  const toggle = (id: RegionId) => setSelected((now) => (now === id ? null : id))

  return (
    <div className="grid gap-x-14 gap-y-8 md:grid-cols-[minmax(0,20rem)_1fr] md:gap-y-6">
      {/* On phones the words come first, so a tap on the figure changes something in view. */}
      <div aria-live="polite" className="min-h-44 max-w-md md:col-start-2 md:min-h-40 md:self-end">
        {chosen ? (
          <div>
            <h3 className="text-lg">{chosen.label}</h3>
            {chosen.measured && (
              <p className="mt-2">
                <span className="numeral font-bold">{ratio.toFixed(2)}</span> shoulder to waist
              </p>
            )}
            <p className="mt-2 leading-relaxed">{chosen.detail}</p>
          </div>
        ) : (
          !failed && (
            <div>
              <h3 className="text-lg">{front ? 'Side delts follow your ratio' : 'Front photo only'}</h3>
              <p className="mt-2 leading-relaxed">
                {front ? bodyNote(score) : "LiftLens takes front photos only, so nothing on the back is measured yet."}
              </p>
            </div>
          )
        )}
      </div>

      <div className="flex flex-col items-center gap-5 md:col-start-1 md:row-span-2 md:row-start-1">
        {failed ? (
          <p className="bg-paper px-5 py-8 leading-relaxed">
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
            <p aria-hidden className="flex items-center gap-2 text-sm">
              <span className={`size-3 ${mark}`} /> {title}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {regions.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={selected === r.id}
                  onClick={() => toggle(r.id)}
                  className={`min-h-11 border px-4 text-sm font-semibold ${
                    selected !== r.id ? 'border-edge hover:border-ink hover:bg-paper' : 'border-ink bg-ink text-paper'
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
