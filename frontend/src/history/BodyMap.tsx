import { useState, type KeyboardEvent } from 'react'
import { region, type BackRegionId, type FrontRegionId, type RegionId } from './regions'

/**
 * Muscle shapes in a 200 x 400 box. `side` shapes are drawn for the left of the
 * figure and mirrored for the right, so the body is exactly symmetric; `centre`
 * shapes are drawn once.
 */
interface Shapes {
  centre?: string[]
  side?: string[]
}

const HEAD = 'M100 13 C111 13 117 23 117 34 C117 46 110 55 100 55 C90 55 83 46 83 34 C83 23 89 13 100 13 Z'

const FRONT: Record<FrontRegionId, Shapes> = {
  head: {
    centre: [HEAD],
    side: ['M92 56 L99 60 L99 70 L84 72 Q90 66 92 56 Z'],
  },
  shoulders: { side: ['M77 74 Q60 74 51 87 Q46 100 50 117 Q57 105 64 97 Q70 89 79 83 Z'] },
  chest: { side: ['M99 80 L99 117 Q86 124 72 118 Q64 111 66 100 Q71 88 83 83 Q92 79 99 80 Z'] },
  arms: {
    side: [
      'M62 108 Q53 113 49 124 L45 151 Q50 159 56 156 L60 136 L64 117 Z',
      'M44 165 Q39 182 34 207 L42 211 L49 190 L55 167 Q50 161 44 165 Z',
    ],
  },
  waist: {
    side: [
      'M88 124 L98 124 L98 139 L87 139 Z',
      'M87 142 L98 142 L98 157 L87 157 Z',
      'M87 160 L98 160 L98 175 L88 175 Z',
      'M88 178 L98 178 L98 201 Q92 197 89 189 Z',
      'M84 124 L70 122 L70 140 L73 166 L72 184 L85 194 L85 160 Z',
    ],
  },
  hips: { side: ['M71 190 L86 198 L99 205 L99 236 Q88 222 74 214 L68 209 Z'] },
  legs: {
    side: [
      'M68 216 Q86 224 97 246 L95 292 Q86 300 76 294 Q66 262 68 216 Z',
      'M84 266 Q95 274 95 290 Q89 297 82 291 Q79 278 84 266 Z',
      'M71 308 Q67 326 70 341 L78 368 L82 368 L82 331 Q80 315 71 308 Z',
      'M86 312 L94 310 L94 340 L90 368 L85 368 L86 330 Z',
    ],
  },
}

/**
 * The whole body outline, left half (mirrored for the right). Drawn under the
 * muscles. It runs 1 unit past the centre so the two halves overlap with no seam.
 */
const SILHOUETTE =
  'M101 52 L92 52 L91 66 Q78 70 64 74 Q50 78 48 94 L46 114 L42 140 L39 164 L34 190 L30 214 Q26 228 31 238 ' +
  'Q37 243 41 234 L45 214 L50 190 L56 164 L60 140 L64 120 L66 112 L68 140 L72 168 L70 186 L66 206 L66 240 ' +
  'L72 300 L68 330 L74 360 L80 378 L74 394 L96 396 L94 378 L96 340 L96 300 L98 250 L101 240 Z'

const MIRROR = 'matrix(-1 0 0 1 200 0)'

/** A left-side shape plus its mirror image. */
function Pair({ d, className }: { d: string; className?: string }) {
  return (
    <>
      <path d={d} className={className} />
      <path d={d} transform={MIRROR} className={className} />
    </>
  )
}

const BACK: Record<BackRegionId, Shapes> = {
  upperBack: {
    // Traps from the neck down the spine, plus the shoulder blades.
    centre: ['M100 56 L92 59 Q87 67 77 73 L84 80 Q93 92 100 128 Q107 92 116 80 L123 73 Q113 67 108 59 Z'],
    side: ['M82 84 L93 100 L90 116 Q80 118 71 110 L69 98 Q73 89 82 84 Z'],
  },
  rearShoulders: { side: ['M75 75 Q60 74 51 87 Q46 100 50 117 Q58 106 64 98 Q69 90 78 83 Z'] },
  backArms: {
    side: [
      'M62 108 Q53 113 49 124 L45 151 Q50 159 56 156 L60 136 L64 117 Z',
      'M44 165 Q39 182 34 207 L42 211 L49 190 L55 167 Q50 161 44 165 Z',
    ],
  },
  lats: { side: ['M70 113 Q80 120 90 120 L92 132 L91 160 Q86 172 76 180 Q72 160 70 140 Z'] },
  lowerBack: { side: ['M94 131 L99 131 L99 198 L86 198 Q84 186 86 178 Q92 170 94 158 Z'] },
  glutes: { side: ['M70 201 Q84 197 99 205 L99 238 Q86 248 70 238 Q64 222 70 201 Z'] },
  hamstrings: {
    side: [
      'M68 246 Q76 250 83 251 L84 296 Q78 298 74 294 Q66 270 68 246 Z',
      'M86 251 Q92 251 97 248 L95 294 Q90 298 87 296 Z',
    ],
  },
  calves: {
    side: [
      'M71 306 Q66 322 70 338 Q74 348 80 346 L82 318 Q80 308 71 306 Z',
      'M85 308 Q94 308 95 322 Q96 340 90 348 Q84 346 84 330 Z',
    ],
  },
}

// Draw order, back to front: overlapping edges belong to the later shape.
const FRONT_ORDER: FrontRegionId[] = ['head', 'legs', 'hips', 'arms', 'waist', 'chest', 'shoulders']
const BACK_ORDER: BackRegionId[] = ['calves', 'hamstrings', 'glutes', 'backArms', 'lowerBack', 'lats', 'upperBack', 'rearShoulders']

interface FigureProps<Id extends RegionId> {
  label: string
  shapes: Record<Id, Shapes>
  order: Id[]
  selected: RegionId | null
  onSelect: (id: RegionId) => void
  /** Back of the head as plain outline, since the back figure has no head part. */
  plainHead?: boolean
  /** Dashed lines where the two widths are taken (front only). */
  widthLines?: boolean
}

/** One body figure: dark outline with muscle groups on top, each of them a button. */
function Figure<Id extends RegionId>({ label, shapes, order, selected, onSelect, plainHead, widthLines }: FigureProps<Id>) {
  function onKey(id: RegionId, event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(id)
    }
  }

  return (
    <svg viewBox="22 6 156 396" className="h-full w-full" role="group" aria-label={label}>
      <g aria-hidden className="pointer-events-none fill-raised">
        <Pair d={SILHOUETTE} />
        {plainHead && <path d={HEAD} />}
      </g>
      {order.map((id) => {
        const r = region(id)
        const isSelected = selected === id
        const fill = r.measured
          ? isSelected ? 'fill-accent' : 'fill-accent/85 hover:fill-accent'
          : isSelected ? 'fill-faint' : 'fill-line hover:fill-deep/70'
        return (
          <g
            key={id}
            role="button"
            tabIndex={0}
            aria-label={`${r.label}: ${r.measured ? 'measured' : 'not measured'}`}
            aria-pressed={isSelected}
            onClick={() => onSelect(id)}
            onKeyDown={(e) => onKey(id, e)}
            strokeWidth="1.5"
            strokeLinejoin="round"
            className={`cursor-pointer stroke-ground outline-none transition-[fill] duration-200 ${fill} [&:focus-visible>path]:stroke-ink`}
          >
            {shapes[id].centre?.map((d) => <path key={d} d={d} />)}
            {shapes[id].side?.map((d) => <Pair key={d} d={d} />)}
          </g>
        )
      })}
      {widthLines && (
        <g aria-hidden className="pointer-events-none stroke-ink" strokeWidth="1" strokeDasharray="4 3">
          <line x1="46" x2="154" y1="98" y2="98" className="animate-dash" />
          <line x1="71" x2="129" y1="168" y2="168" className="animate-dash" />
        </g>
      )}
    </svg>
  )
}

const VIEWS = [
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
] as const

/**
 * What V1 measures, part by part. Front: shoulders and waist in the accent
 * colour, everything else grey. Back: all grey, because V1 takes a front photo
 * only. One large figure at a time; switching views turns the body around.
 */
export function BodyMap({ ratio }: { ratio: number | null }) {
  const [view, setView] = useState<'front' | 'back'>('front')
  const [selected, setSelected] = useState<RegionId | null>('shoulders')
  const chosen = selected ? region(selected) : null

  function onView(next: 'front' | 'back') {
    setView(next)
    setSelected(next === 'front' ? 'shoulders' : null)
  }

  return (
    <div className="grid items-center gap-8 md:grid-cols-[minmax(0,22rem)_1fr] md:gap-14">
      <div>
        <div className="mx-auto h-[30rem] w-full max-w-72 perspective-distant sm:h-[34rem]">
          <div
            className={`relative h-full w-full transition-transform duration-700 ease-measure transform-3d ${view === 'back' ? 'rotate-y-180' : ''}`}
          >
            <div className="absolute inset-0 backface-hidden" inert={view !== 'front'}>
              <Figure label="Front of the body" shapes={FRONT} order={FRONT_ORDER} selected={selected} onSelect={setSelected} widthLines />
            </div>
            <div className="absolute inset-0 rotate-y-180 backface-hidden" inert={view !== 'back'}>
              <Figure label="Back of the body" shapes={BACK} order={BACK_ORDER} selected={selected} onSelect={setSelected} plainHead />
            </div>
          </div>
        </div>
      </div>

      <div>
        <div role="group" aria-label="View" className="relative inline-grid grid-cols-2 rounded-[10px] border border-line bg-surface p-1">
          <span
            aria-hidden
            className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-raised transition-transform duration-300 ease-measure ${view === 'back' ? 'translate-x-full' : ''}`}
          />
          {VIEWS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => onView(id)}
              className={`relative min-h-9 rounded-md px-6 text-sm font-medium transition-colors ${view === id ? 'text-ink' : 'text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div aria-live="polite" className="mt-6 min-h-40 max-w-md">
          {chosen ? (
            <div key={chosen.id} className="animate-appear">
              <h3 className="text-xl">{chosen.label}</h3>
              {chosen.measured && ratio !== null && (
                <p className="mt-2 text-sm text-muted">
                  <span className="numeral text-3xl font-semibold text-accent">{ratio.toFixed(2)}</span> shoulder to waist
                </p>
              )}
              <p className="mt-2 leading-relaxed text-muted">{chosen.detail}</p>
            </div>
          ) : (
            <p className="leading-relaxed text-muted">
              {view === 'back'
                ? "LiftLens takes a front photo only, so nothing here is measured yet. Tap a muscle to see its name."
                : 'Tap a part of the body to see what LiftLens does with it.'}
            </p>
          )}
        </div>

        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-[3px] w-5 rounded-full bg-accent" /> Measured
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-[3px] w-5 rounded-full bg-faint" /> Not measured
          </li>
        </ul>
      </div>
    </div>
  )
}
