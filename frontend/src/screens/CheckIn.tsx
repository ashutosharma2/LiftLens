import { useEffect, useReducer, useRef, useState, type DragEvent } from 'react'
import { Camera, Frame, ImageUp, MoveHorizontal, PersonStanding, Repeat, ScanFace, Smartphone, type LucideIcon } from 'lucide-react'
import { createBeeper, type Beeper } from '../capture/beep'
import { BodyOutline } from '../capture/BodyOutline'
import { openCamera, stopCamera } from '../capture/camera'
import { startCountdown } from '../capture/countdown'
import { cameraOn, COUNTDOWN_SECONDS, initialPhase, next, PROBLEM_MESSAGE, type CaptureProblem } from '../capture/flow'
import { LiveGuide } from '../capture/LiveGuide'
import { fileToCanvas, frameToCanvas } from '../capture/photo'
import { PhotoCount } from '../capture/PhotoCount'
import { SetupDiagram } from '../capture/SetupDiagram'
import { Overlay, PhotoView, Stage, StageLayout } from '../capture/Stage'
import { STEP_FOCUS, STEP_ID } from '../capture/stepFocus'
import { preloadModels } from '../measure/models'
import { isComplete, PHOTOS_PER_CHECKIN, type AcceptedPhoto } from '../measure/photoSet'
import { buttonClass } from '../ui/buttonClass'
import { Button, Notice, Viewfinder } from '../ui/kit'
import { MeasureStep } from './MeasureStep'
import { SaveStep } from './SaveStep'

// The setup tips. The first is the only guard against a tilted phone, so keep it.
const TIPS: { icon: LucideIcon; text: string }[] = [
  { icon: Smartphone, text: 'Phone upright at chest height' },
  { icon: MoveHorizontal, text: 'Step back about 2\u00a0m' },
  { icon: PersonStanding, text: 'Face the camera, arms slightly out' },
  { icon: Repeat, text: 'Same clothes, light and spot each time' },
]

// What to look for on the review screen. Prompts for the person, not results:
// nothing has been checked yet, so no ticks.
const REVIEW_CHECKS: { icon: LucideIcon; text: string }[] = [
  { icon: Frame, text: 'In frame' },
  { icon: ScanFace, text: 'Facing camera' },
  { icon: PersonStanding, text: 'Arms out' },
]

/**
 * Guided check-in: three photos, each with a propped phone, front camera, body
 * outline and 10 s countdown, stepping out of frame between them (ADR-009).
 */
export function CheckIn() {
  const [phase, dispatch] = useReducer(next, initialPhase)
  // Photos measured and accepted so far: only their numbers, never the photos.
  const [accepted, setAccepted] = useState<AcceptedPhoto[]>([])
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const cancelCountdownRef = useRef<(() => void) | null>(null)
  const beeperRef = useRef<Beeper | null>(null)
  const mountedRef = useRef(true)
  const [videoAspect, setVideoAspect] = useState(3 / 4)
  const [dragging, setDragging] = useState(false)

  // The camera runs only while opening, live or counting down. Leaving those
  // phases, or leaving the screen, turns it off.
  const wantCamera = cameraOn(phase)
  useEffect(() => {
    if (wantCamera) return
    stopCamera(streamRef.current)
    streamRef.current = null
  }, [wantCamera])

  useEffect(() => {
    mountedRef.current = true
    // Start downloading the measuring models now, so they're usually ready by
    // the time the photo is taken. Failures surface later, on the measuring step.
    preloadModels().catch(() => {})
    return () => {
      mountedRef.current = false
      cancelCountdownRef.current?.()
      beeperRef.current?.close()
      stopCamera(streamRef.current)
      streamRef.current = null
    }
  }, [])

  // Each step starts at its top, however far down the last one was scrolled. Its
  // controls take the focus too: the button that led here is gone.
  const step = `${phase.kind} ${accepted.length}`
  const shownStepRef = useRef(step)
  useEffect(() => {
    if (shownStepRef.current === step) return
    shownStepRef.current = step
    window.scrollTo(0, 0)
    document.getElementById(STEP_ID)?.focus({ preventScroll: true })
  }, [step])

  // Show the stream once the video element exists.
  useEffect(() => {
    if (phase.kind === 'live' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [phase.kind])

  async function onOpenCamera() {
    dispatch({ type: 'open' })
    try {
      const stream = await openCamera()
      if (!mountedRef.current) return stopCamera(stream)
      streamRef.current = stream
      dispatch({ type: 'cameraReady' })
    } catch (problem) {
      dispatch({ type: 'failed', problem: problem as CaptureProblem })
    }
  }

  function onStart() {
    beeperRef.current ??= createBeeper()
    const beeper = beeperRef.current
    dispatch({ type: 'start' })
    beeper.tick()
    cancelCountdownRef.current = startCountdown(
      COUNTDOWN_SECONDS,
      (secondsLeft) => {
        beeper.tick()
        dispatch({ type: 'tick', secondsLeft })
      },
      () => {
        cancelCountdownRef.current = null
        const video = videoRef.current
        if (!video || video.videoWidth === 0) return dispatch({ type: 'failed', problem: 'failed' })
        beeper.shutter()
        dispatch({ type: 'captured', photo: frameToCanvas(video) })
      },
    )
  }

  function onCancel() {
    cancelCountdownRef.current?.()
    cancelCountdownRef.current = null
    dispatch({ type: 'cancel' })
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    try {
      dispatch({ type: 'uploaded', photo: await fileToCanvas(file) })
    } catch {
      dispatch({ type: 'failed', problem: 'bad-file' })
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    void onFile(event.dataTransfer.files[0])
  }

  function onRetake() {
    const fromCamera = phase.kind === 'review' && phase.source === 'camera'
    dispatch({ type: 'retake' })
    if (fromCamera) void onOpenCamera()
  }

  function onUsePhoto(photo: AcceptedPhoto) {
    setAccepted((photos) => [...photos, photo])
    dispatch({ type: 'restart' })
  }

  function onStartOver() {
    setAccepted([])
    dispatch({ type: 'restart' })
  }

  if (isComplete(accepted)) return <SaveStep photos={accepted} onStartOver={onStartOver} />

  const done = accepted.length

  if (phase.kind === 'setup') {
    return (
      <div className="grid gap-10 pt-8 lg:min-h-[calc(100dvh-6rem)] lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
        <title>New check-in | LiftLens</title>
        <div className="order-2 lg:order-none">
          <SetupDiagram />
          <ul className="mt-7 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {TIPS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[0.9375rem]">
                <Icon aria-hidden className="size-5 shrink-0 text-accent" strokeWidth={1.75} />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div {...STEP_FOCUS} className="outline-none focus-visible:outline-none">
          <h1 className="text-title leading-tight">{done === 0 ? 'New check-in' : `Photo ${done + 1} of ${PHOTOS_PER_CHECKIN}`}</h1>
          <p className="mt-2 max-w-md leading-relaxed text-muted">
            {done === 0
              ? `You'll take ${PHOTOS_PER_CHECKIN} photos, stepping out of frame between each. Their average is steadier than any single one.`
              : `Photo ${done} is measured. Step out of frame, come back in, then take the next one.`}
          </p>
          <div className="mt-6 max-w-md">
            <PhotoCount done={done} />
          </div>

          <Viewfinder
            active={dragging}
            className={`mt-8 max-w-md rounded-md p-7 transition-colors duration-300 sm:p-9 ${dragging ? 'bg-raised' : 'bg-surface'}`}
          >
            <div
              onDragEnter={() => setDragging(true)}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setDragging(false)}
              onDrop={onDrop}
              className="space-y-3"
            >
              <Button type="button" onClick={onOpenCamera} className="w-full">
                <Camera aria-hidden className="size-5" strokeWidth={2} />
                Open camera
              </Button>
              <label
                className={`${buttonClass('secondary', 'w-full cursor-pointer')} has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent`}
              >
                <ImageUp aria-hidden className="size-5" strokeWidth={1.75} />
                Choose a photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = '' // so choosing the same file again still fires
                    void onFile(file)
                  }}
                  className="sr-only"
                />
              </label>
              {/* Dropping a file needs a mouse, so phones don't get the hint or the space for it. */}
              <p className="hidden pt-1 text-center text-sm text-faint lg:block" aria-live="polite">
                {dragging ? 'Drop it to measure it here' : 'or drop a front photo here'}
              </p>
            </div>
          </Viewfinder>

          {phase.problem && (
            <div className="mt-5 max-w-md">
              <Notice tone="error">{PROBLEM_MESSAGE[phase.problem]}</Notice>
            </div>
          )}
          <p className="mt-5 max-w-md text-sm leading-relaxed text-faint">Photos are measured on this device and never uploaded.</p>
          {done > 0 && (
            <Button type="button" variant="quiet" onClick={onStartOver} className="mt-3 -ml-5">
              Start over
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (phase.kind === 'opening' || phase.kind === 'live' || phase.kind === 'countdown') {
    const counting = phase.kind === 'countdown'
    return (
      <StageLayout
        label={counting ? 'Get into the outline' : 'Line up with the outline'}
        picture={
          <Stage aspect={videoAspect}>
            {/* Mirrored like a mirror; the captured photo isn't. */}
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={(e) => setVideoAspect(e.currentTarget.videoWidth / e.currentTarget.videoHeight)}
              className="h-full w-full -scale-x-100 object-cover"
            />
            {/* Thick, shadowed outline and a big corner number: readable from about 2 m away.
                During the countdown the live guide colours the outline and draws the arms. */}
            {counting ? (
              <LiveGuide videoRef={videoRef} />
            ) : (
              <BodyOutline lineWidth={1.2} className="text-ink drop-shadow-[0_0_3px_rgb(0_0_0_/_0.8)] transition-colors duration-500" />
            )}
            {phase.kind === 'opening' && <Overlay>Starting camera…</Overlay>}
            {counting && (
              <>
                <span
                  key={phase.secondsLeft}
                  aria-live="assertive"
                  className="numeral absolute top-2 right-5 animate-drop text-[20dvh] leading-none font-semibold text-accent drop-shadow-[0_2px_6px_rgb(0_0_0_/_0.8)]"
                >
                  {phase.secondsLeft}
                </span>
                {/* Time running out, seen from the corner of an eye. */}
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-2.5 origin-left animate-run-down bg-accent"
                  style={{ animationDuration: `${COUNTDOWN_SECONDS}s` }}
                />
              </>
            )}
          </Stage>
        }
      >
        <div className="hidden lg:block">
          <h1 className="text-2xl">{counting ? 'Get into the outline' : 'Line up with the outline'}</h1>
          <p className="mt-2 leading-relaxed text-muted">
            {counting
              ? 'Hold still when the number runs out. The photo takes itself.'
              : `Press Start, then step back. You have ${COUNTDOWN_SECONDS} seconds to get into place.`}
          </p>
        </div>
        {!counting && (
          <p className="text-center text-sm text-muted lg:hidden">Tap Start, then step back. You have {COUNTDOWN_SECONDS} seconds.</p>
        )}
        <div className="mt-4 lg:mt-8">
          {counting ? (
            <Button type="button" variant="secondary" onClick={onCancel} className="w-full">
              Cancel
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="secondary" onClick={onCancel}>
                Back
              </Button>
              <Button type="button" onClick={onStart} disabled={phase.kind === 'opening'}>
                Start
              </Button>
            </div>
          )}
        </div>
      </StageLayout>
    )
  }

  if (phase.kind === 'review') {
    return (
      <StageLayout
        label="Does this photo work?"
        picture={
          <Stage aspect={phase.photo.width / phase.photo.height}>
            <PhotoView photo={phase.photo} />
            <BodyOutline className="text-accent/80" />
            {phase.source === 'camera' && <span aria-hidden className="pointer-events-none absolute inset-0 animate-flash bg-white" />}
          </Stage>
        }
      >
        <h1 className="hidden text-2xl lg:block">Does this one work?</h1>
        <ul aria-label="Check your photo" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm lg:mt-5 lg:flex-col lg:gap-4 lg:text-base">
          {REVIEW_CHECKS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2 lg:gap-3">
              <Icon aria-hidden className="size-4 shrink-0 text-accent lg:size-5" strokeWidth={1.75} />
              {text}
            </li>
          ))}
        </ul>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:mt-8">
          <Button type="button" variant="secondary" onClick={onRetake}>
            Retake
          </Button>
          <Button type="button" onClick={() => dispatch({ type: 'use' })}>
            Measure it
          </Button>
        </div>
      </StageLayout>
    )
  }

  // ready: measure the photo on this device, then use or retake it.
  return (
    <MeasureStep photo={phase.photo} photoNumber={done + 1} onRetake={() => dispatch({ type: 'restart' })} onUse={onUsePhoto} />
  )
}
