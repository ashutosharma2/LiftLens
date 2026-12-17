import { useEffect, useState } from 'react'
import { useSession } from '../auth/sessionContext'
import { PhotoView, Stage, StageLayout } from '../capture/Stage'
import { assess, outcomeMessage, type Outcome } from '../measure/checkin'
import { detectPerson, PERSON_VALUE, preloadModels, setMode } from '../measure/models'
import { PHOTOS_PER_CHECKIN, type AcceptedPhoto } from '../measure/photoSet'
import { Button, Notice } from '../ui/kit'
import { RollingNumber } from '../ui/RollingNumber'

type Step = 'loading' | 'pose' | 'measuring'

const STEPS: { id: Step; label: string }[] = [
  { id: 'loading', label: 'Loading models' },
  { id: 'pose', label: 'Finding your pose and outline' },
  { id: 'measuring', label: 'Measuring' },
]

type State =
  | { kind: 'working'; step: Step }
  | { kind: 'done'; outcome: Outcome }
  | { kind: 'error'; message: string }

/** Let the browser paint the current step before the next blocking model call. */
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))

/**
 * Measures one of the check-in's photos on this device and shows the result
 * over the photo. The person then uses it or retakes it; nothing is saved
 * until the check-in has all its photos. Retake what's meaningless; a flagged
 * shoulder outline or arms held differently from the baseline can still be
 * used, and the check-in is then saved flagged (ADR-013).
 */
export function MeasureStep({
  photo,
  photoNumber,
  onRetake,
  onUse,
}: {
  photo: HTMLCanvasElement
  photoNumber: number
  onRetake: () => void
  onUse: (photo: AcceptedPhoto) => void
}) {
  const { loadHistory } = useSession()
  const [state, setState] = useState<State>({ kind: 'working', step: 'loading' })

  useEffect(() => {
    let cancelled = false
    const show = (step: Step) => !cancelled && setState({ kind: 'working', step })

    // The baseline check-in's mean arm angle, for the pose check. If History can't be
    // read, fall back to the first-photo range rather than block measuring;
    // a signed-out user is sent to sign in when they save.
    const baselineArmAngle = loadHistory()
      .then((history) => history.baselineArmAngleDeg ?? null)
      .catch(() => null)

    ;(async () => {
      try {
        const models = await preloadModels()
        // The live guide switches the model to camera frames during the countdown; switch it back first.
        await setMode(models, 'photo')
        show('pose')
        await nextFrame()
        const person = detectPerson(models, photo)
        show('measuring')
        await nextFrame()
        const reference = await baselineArmAngle
        const outcome = person
          ? assess(person.landmarks, photo.width, photo.height, person.maskRowAt, PERSON_VALUE, reference)
          : assess(null, photo.width, photo.height, () => new Uint8Array(0), PERSON_VALUE, reference)
        if (!cancelled) setState({ kind: 'done', outcome })
      } catch {
        if (!cancelled) {
          setState({
            kind: 'error',
            message: "The measuring models couldn't load or run on this device. Check your connection and try again.",
          })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [photo, loadHistory])

  function onUsePhoto() {
    if (state.kind !== 'done' || state.outcome.kind !== 'measured') return
    const { ingredients, measurements, flagged, offPose } = state.outcome
    onUse({ ingredients, ratio: measurements.shoulderToWaist, flagged, offPose: offPose !== null })
  }

  const outcome = state.kind === 'done' ? state.outcome : null
  const message = outcome ? outcomeMessage(outcome) : null
  const measured = outcome?.kind === 'measured' ? outcome : null
  // Won't count towards progress: a doubtful shoulder outline, or arms held differently from the baseline.
  const uncounted = measured !== null && (measured.flagged || measured.offPose !== null)

  return (
    <StageLayout
      label={`Photo ${photoNumber} of ${PHOTOS_PER_CHECKIN}`}
      picture={
        <Stage aspect={photo.width / photo.height} withResult>
          <PhotoView photo={photo} />
          {state.kind === 'working' && <Scanning />}
          {measured && <Lines outcome={measured} width={photo.width} height={photo.height} />}
        </Stage>
      }
    >
      {/* Read out as it changes: the steps, then the result. */}
      <div aria-live="polite">
        {state.kind === 'working' && <Steps step={state.step} />}
        {state.kind === 'error' && <Notice tone="error">{state.message}</Notice>}

        {measured && (
          <div className="text-center lg:text-left">
            <p className="text-muted">
              Photo {photoNumber} of {PHOTOS_PER_CHECKIN}
            </p>
            <RollingNumber
              value={measured.measurements.shoulderToWaist.toFixed(2)}
              className={`mt-1 text-7xl font-semibold lg:text-8xl ${uncounted ? 'text-flag' : 'text-ink'}`}
            />
            {/* Local dev only: 3 decimals and the arm angle, for calibrating noise and pose tolerance (dev/noise.py). */}
            {import.meta.env.DEV && (
              <p className="numeral mt-1 text-xs tracking-normal text-faint">
                dev: {measured.measurements.shoulderToWaist.toFixed(3)}, arms {measured.measurements.armAngleDeg.toFixed(1)}°
              </p>
            )}
            {!uncounted && (
              <p className="mt-3 leading-relaxed text-muted">
                {photoNumber < PHOTOS_PER_CHECKIN
                  ? 'Use it, then step out of frame and come back for the next.'
                  : "Use it to see the check-in's average."}
              </p>
            )}
          </div>
        )}

        {message && (
          <div className={measured ? 'mt-4' : ''}>
            <Notice tone={measured ? 'flag' : 'error'}>{message}</Notice>
          </div>
        )}
      </div>

      {state.kind !== 'working' && (
        <div className={`mt-5 grid gap-3 lg:mt-8 ${measured ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Button type="button" variant={measured ? 'secondary' : 'primary'} onClick={onRetake}>
            Retake
          </Button>
          {measured && (
            <Button type="button" onClick={onUsePhoto}>
              {measured.flagged ? 'Use flagged' : 'Use photo'}
            </Button>
          )}
        </div>
      )}
    </StageLayout>
  )
}

/** A line reading its way down the photo, with a trail behind it. */
function Scanning() {
  return (
    <div aria-hidden className="absolute inset-0 bg-ground/45">
      <div className="absolute inset-x-0 h-0.5 animate-scan bg-accent shadow-[0_0_18px_3px] shadow-accent/60" />
      <div className="absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0_5px,rgb(69_214_160_/_0.1)_5px_6px)]" />
    </div>
  )
}

/** What's happening to the photo, ticking off as it goes. */
function Steps({ step }: { step: Step }) {
  const current = STEPS.findIndex((s) => s.id === step)
  return (
    <ol className="space-y-3">
      {STEPS.map((s, i) => (
        <li
          key={s.id}
          className={`flex items-center gap-3.5 transition-colors duration-300 ${i === current ? 'text-ink' : i < current ? 'text-muted' : 'text-faint'}`}
        >
          <span aria-hidden className="relative h-0.5 w-8 overflow-hidden rounded-full bg-line">
            <span
              className={`absolute inset-0 origin-left bg-accent transition-transform duration-700 ease-measure ${
                i < current ? '' : i === current ? 'scale-x-50 animate-loading' : 'scale-x-0'
              }`}
            />
          </span>
          {s.label}
        </li>
      ))}
    </ol>
  )
}

/** Calipers opening where the shoulders and waist were measured, in photo pixels. */
function Lines({ outcome, width, height }: { outcome: Extract<Outcome, { kind: 'measured' }>; width: number; height: number }) {
  const m = outcome.measurements
  const stroke = Math.max(width, height) / 240
  const rows = [
    { y: m.shoulderY, ...m.shoulderEdges },
    { y: m.waistY, ...m.waistEdges },
  ]
  return (
    <svg
      role="img"
      aria-label={`Measured lines: shoulders and waist, ratio ${m.shoulderToWaist.toFixed(2)}`}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full drop-shadow-[0_0_4px_rgb(0_0_0_/_0.9)]"
    >
      {rows.map(({ y, left, right }, i) => (
        <g
          key={y}
          strokeWidth={stroke}
          strokeLinecap="round"
          className={`animate-caliper [transform-box:fill-box] [transform-origin:center] ${outcome.flagged || outcome.offPose ? 'stroke-flag' : 'stroke-accent'}`}
          style={{ animationDelay: `${i * 220}ms` }}
        >
          <line x1={left} y1={y} x2={right} y2={y} />
          <line x1={left} y1={y - stroke * 5} x2={left} y2={y + stroke * 5} />
          <line x1={right} y1={y - stroke * 5} x2={right} y2={y + stroke * 5} />
        </g>
      ))}
    </svg>
  )
}
