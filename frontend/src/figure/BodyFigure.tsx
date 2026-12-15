import { useEffect, useEffectEvent, useRef } from 'react'
import { region, type RegionId } from '../history/regions'
import { motionEnabled } from '../ui/motion'
import { loadAll, loadFrame, nearestFrame } from './bodyFrames'
import { deltSize, frameAt, FRAMES, frontness, HEIGHT, MUSCLES, nearestTurn, shoulderLine, strongest, WAIST_LINE, WIDTH, type Line } from './bodyModel'
import { bodyRenderer, muscleValues } from './bodyRenderer'

/** Where he stands before he turns to face the front. */
const ENTER_FROM = -38
const LINES_MS = 650
const DEGREES_PER_PIXEL = 0.6
const KEY_STEP = 30

const rearDelts = MUSCLES.indexOf('shoulders')
const muscleIndex = (id: RegionId) => (id === 'rearShoulders' ? rearDelts : MUSCLES.indexOf(id))
const facing = (angle: number) => Math.cos((angle * Math.PI) / 180)
const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

/** A width with a tick at each end, opened from its middle. */
function caliper({ y, left, right }: Line, open: number): string {
  const middle = (left + right) / 2
  const x1 = (middle + (left - middle) * open).toFixed(1)
  const x2 = (middle + (right - middle) * open).toFixed(1)
  return `M${x1} ${y - 12}V${y + 12}M${x1} ${y}H${x2}M${x2} ${y - 12}V${y + 12}`
}

const VIEWS = [
  { angle: 0, label: 'Front' },
  { angle: 180, label: 'Back' },
] as const

interface Props {
  /** How much wider his shoulders are drawn than normal, in percent. His waist never changes. */
  change: number
  /** The muscle group to pick out. Without onSelect, tapping him does nothing. */
  selected?: RegionId | null
  onSelect?: (id: RegionId) => void
  /** Whether his front is showing; reported as he turns. With onFront he gets Front and Back buttons. */
  front?: boolean
  onFront?: (front: boolean) => void
  /** How quickly his delts follow a new change, in milliseconds. */
  growMs?: number
  /** Fetch the pictures of the whole turn only once someone reaches for him. */
  lazyTurn?: boolean
  /** Sets his height; the width follows. */
  className?: string
  /** The pictures or WebGL aren't available. */
  onFail: () => void
}

/**
 * An anatomical figure that turns. What LiftLens measures is lit in the accent
 * colour, with a line across each width; a chosen muscle is picked out in a
 * neutral tone. His side delts follow the score. He turns to the front, the two
 * lines open, and his delts grow to this check-in's size; after that he only
 * moves when he's touched.
 */
export function BodyFigure({
  change,
  selected = null,
  onSelect,
  front = true,
  onFront,
  growMs = 320,
  lazyTurn = false,
  className = 'h-[30rem] sm:h-[36rem]',
  onFail,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const shoulderRef = useRef<SVGPathElement>(null)
  const shoulderLabelRef = useRef<SVGTextElement>(null)
  const linesRef = useRef<SVGGElement>(null)
  const waistRef = useRef<SVGPathElement>(null)
  const propsRef = useRef({ change, selected, growMs })
  // Set by the drawing effect, for the controls outside it.
  const figureRef = useRef({ wake: () => {}, turn: (_angle: number) => {}, faceUs: () => {} })
  const tappedRef = useRef(false)
  const select = useEffectEvent((id: RegionId) => onSelect?.(id))
  const turned = useEffectEvent((isFront: boolean) => onFront?.(isFront))
  const fail = useEffectEvent(onFail)

  useEffect(() => {
    if (propsRef.current.change !== change) figureRef.current.faceUs()
    propsRef.current = { change, selected, growMs }
    // A muscle chosen from the list may be on the far side; one tapped on the figure is already in view.
    if (selected && !tappedRef.current) figureRef.current.turn(region(selected).view === 'back' ? 180 : 0)
    tappedRef.current = false
    figureRef.current.wake()
  }, [change, selected, growMs])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    // Made here rather than in the markup, so a remount starts with a fresh drawing context.
    const canvas = document.createElement('canvas')
    canvas.className = 'block h-full w-full'
    stage.prepend(canvas)
    const draw = bodyRenderer(canvas)
    if (!draw) {
      fail()
      return () => canvas.remove()
    }

    const still = !motionEnabled()
    const look = { size: 0, focus: 0, measured: new Float32Array(MUSCLES.length), picked: new Float32Array(MUSCLES.length) }
    let angle = still ? 0 : ENTER_FROM
    let goal: number | null = 0
    let velocity = 0
    let ready = false
    let seen = still
    let arrived = still
    let opened = still ? 1 : 0
    let frame = 0
    let before = 0
    let gone = false
    let drag: { id: number; x: number; y: number; moved: boolean } | null = null

    function wake() {
      if (!frame && ready && seen && !gone) {
        before = 0
        frame = requestAnimationFrame(tick)
      }
    }

    /** Moves everything a step closer to where it belongs, and stops once it's all there. */
    function tick(now: number) {
      frame = 0
      const elapsed = before ? Math.min(50, now - before) : 16
      before = now
      const step = (ms: number) => (motionEnabled() ? 1 - Math.exp(-elapsed / ms) : 1)
      let moving = false

      if (drag?.moved) {
        goal = null
      } else if (goal !== null) {
        const left = goal - angle
        angle += left * step(190)
        if (Math.abs(goal - angle) < 0.3) {
          angle = goal = nearestTurn(0, goal)
          arrived = true
        } else moving = true
      } else if (Math.abs(velocity) > 0.004 && motionEnabled()) {
        angle += velocity * elapsed
        velocity *= Math.exp(-elapsed / 240)
        moving = true
      } else {
        // Left nearly facing the front or the back: finish the turn.
        const rest = nearestTurn(angle, facing(angle) > 0 ? 0 : 180)
        if (Math.abs(rest - angle) < 12 && rest !== angle) {
          goal = rest
          moving = true
        }
      }

      if (arrived && opened < 1) {
        opened = motionEnabled() ? Math.min(1, opened + elapsed / LINES_MS) : 1
        moving = true
      }
      const target = deltSize(propsRef.current.change)
      if (arrived && opened === 1 && look.size !== target) {
        look.size += (target - look.size) * step(propsRef.current.growMs)
        if (Math.abs(target - look.size) < 0.002) look.size = target
        else moving = true
      }

      const chosen = propsRef.current.selected
      const inFront = frontness(angle)
      MUSCLES.forEach((id, i) => {
        const isChosen = chosen !== null && muscleIndex(chosen) === i
        const { measured } = region(id)
        // Only the front photo is measured, so the accent fades as he turns away.
        const lit = measured ? inFront * (chosen === null || isChosen ? 1 : 0.5) : 0
        const pale = isChosen && !region(chosen).measured ? 1 : 0
        for (const [values, wanted] of [[look.measured, lit], [look.picked, pale]] as const) {
          if (Math.abs(values[i] - wanted) < 0.004) values[i] = wanted
          else {
            values[i] += (wanted - values[i]) * step(110)
            moving = true
          }
        }
      })

      look.focus = Math.max(...look.picked)

      const picture = nearestFrame(frameAt(angle))
      if (picture) draw!(picture, look)
      drawLines()
      turned(facing(angle) >= 0)
      const degrees = Math.round(((angle % 360) + 360) % 360) % 360
      stage!.setAttribute('aria-valuenow', String(degrees))
      stage!.setAttribute('aria-valuetext', ['Front', 'Side', 'Back', 'Side'][Math.round(degrees / 90) % 4])
      if (moving || drag?.moved) frame = requestAnimationFrame(tick)
    }

    /** The two widths are only true from the front, so the lines go as soon as he turns. */
    function drawLines() {
      const off = Math.abs(nearestTurn(0, angle))
      const open = easeOut(opened)
      const shoulders = shoulderLine(look.size)
      linesRef.current?.setAttribute('opacity', String(Math.min(open, Math.max(0, 1 - (off - 3) / 8))))
      shoulderRef.current?.setAttribute('d', caliper(shoulders, open))
      waistRef.current?.setAttribute('d', caliper(WAIST_LINE, open))
      shoulderLabelRef.current?.setAttribute('x', String(shoulders.bodyEdge + 18))
    }

    function turn(to: number) {
      velocity = 0
      goal = nearestTurn(angle, to)
      loadFrame(frameAt(goal)).then(wake, () => {})
      wake()
    }
    /** From the side the delts hide how wide they are, so a new width turns him back to the front. */
    function faceUs() {
      if (Math.abs(facing(angle)) < 0.6) turn(0)
    }
    figureRef.current = { wake, turn, faceUs }

    let wantedAll = false
    function wantAll() {
      if (wantedAll) return
      wantedAll = true
      void loadAll(frameAt(angle))
    }

    // The pictures are fetched as the figure comes near the screen, and he starts once he's on it.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        near.disconnect()
        const first = still ? [0] : Array.from({ length: 7 }, (_, i) => (FRAMES - i) % FRAMES)
        // Only the front has to arrive. Any other angle that doesn't is covered by its neighbour.
        Promise.allSettled(first.map(loadFrame)).then(([facingUs]) => {
          if (gone) return
          if (facingUs.status === 'rejected') return fail()
          ready = true
          wake()
          if (!lazyTurn) wantAll()
        })
      },
      { rootMargin: '400px' },
    )
    near.observe(stage)
    const onScreen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        onScreen.disconnect()
        seen = true
        wake()
      },
      { threshold: 0.35 },
    )
    onScreen.observe(stage)

    function onDown(event: PointerEvent) {
      if (event.button !== 0 || drag) return
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      velocity = 0
      stage!.setPointerCapture(event.pointerId)
    }
    let movedAt = 0
    function onMove(event: PointerEvent) {
      if (event.pointerId !== drag?.id) return
      const by = event.clientX - drag.x
      if (!drag.moved) {
        if (Math.abs(by) < 6) return
        drag.moved = true
        arrived = true
      }
      drag.x = event.clientX
      angle += by * DEGREES_PER_PIXEL
      velocity = (by * DEGREES_PER_PIXEL) / Math.max(8, event.timeStamp - movedAt)
      movedAt = event.timeStamp
      wake()
    }
    function onUp(event: PointerEvent) {
      if (event.pointerId !== drag?.id) return
      const tapped = !drag.moved && event.type === 'pointerup'
      if (event.timeStamp - movedAt > 80) velocity = 0 // held still before letting go
      drag = null
      if (tapped) pick(event)
      wake()
    }
    function pick(event: PointerEvent) {
      const box = canvas.getBoundingClientRect()
      const picture = nearestFrame(frameAt(angle))
      if (!picture) return
      const id = strongest(muscleValues(picture, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height))
      if (!id) return
      const behind = facing(angle) < 0
      tappedRef.current = true
      select(behind && id === 'shoulders' ? 'rearShoulders' : behind && id === 'waist' ? 'back' : id)
    }
    function onKey(event: KeyboardEvent) {
      const to = { ArrowLeft: angle - KEY_STEP, ArrowRight: angle + KEY_STEP, Home: 0, End: 180 }[event.key]
      if (to === undefined) return
      event.preventDefault()
      turn(to)
    }
    const lost = () => fail()
    stage.addEventListener('pointerenter', wantAll)
    stage.addEventListener('focus', wantAll)
    stage.addEventListener('pointerdown', onDown)
    stage.addEventListener('pointermove', onMove)
    stage.addEventListener('pointerup', onUp)
    stage.addEventListener('pointercancel', onUp)
    stage.addEventListener('keydown', onKey)
    canvas.addEventListener('webglcontextlost', lost)

    return () => {
      gone = true
      cancelAnimationFrame(frame)
      near.disconnect()
      onScreen.disconnect()
      stage.removeEventListener('pointerenter', wantAll)
      stage.removeEventListener('focus', wantAll)
      stage.removeEventListener('pointerdown', onDown)
      stage.removeEventListener('pointermove', onMove)
      stage.removeEventListener('pointerup', onUp)
      stage.removeEventListener('pointercancel', onUp)
      stage.removeEventListener('keydown', onKey)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
  }, [lazyTurn])

  return (
    <>
      <div
        ref={stageRef}
        role="slider"
        tabIndex={0}
        aria-label="Turn the figure"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={0}
        className={`relative cursor-grab touch-pan-y select-none active:cursor-grabbing ${className}`}
        style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
      >
        <svg aria-hidden viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          <g ref={linesRef} opacity={0}>
            <g className="fill-none stroke-ink" strokeWidth="3.5" strokeLinecap="round">
              <path ref={shoulderRef} />
              <path ref={waistRef} />
            </g>
            <g className="fill-ink text-[25px] font-medium" dominantBaseline="central">
              <text ref={shoulderLabelRef} y={shoulderLine(0).y}>
                Shoulders
              </text>
              <text x={WAIST_LINE.bodyEdge + 18} y={WAIST_LINE.y}>
                Waist
              </text>
            </g>
          </g>
        </svg>
      </div>

      {onFront && (
        <div role="group" aria-label="View" className="relative grid grid-cols-2 rounded-[10px] border border-line bg-surface p-1">
          <span
            aria-hidden
            className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-raised transition-transform duration-300 ease-measure ${front ? '' : 'translate-x-full'}`}
          />
          {VIEWS.map(({ angle, label }) => {
            const shown = front === (angle === 0)
            return (
              <button
                key={label}
                type="button"
                aria-pressed={shown}
                onClick={() => figureRef.current.turn(angle)}
                className={`relative min-h-10 rounded-md px-7 text-sm font-medium transition-colors ${shown ? 'text-ink' : 'text-muted hover:text-ink'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
