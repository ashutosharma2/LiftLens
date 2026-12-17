import { useEffect, useState, type RefObject } from 'react'
import { useSession } from '../auth/sessionContext'
import {
  guideFor,
  guideMessage,
  isSeen,
  MAX_READINGS_PER_SECOND,
  readArms,
  smoothArms,
  SMOOTHING_MS,
  type ArmReading,
  type GuideLevel,
  type GuideState,
} from '../measure/guide'
import { LANDMARK, type Landmark, type Point } from '../measure/maths'
import { detectJoints, preloadModels, setMode } from '../measure/models'
import { BodyOutline } from './BodyOutline'

const OUTLINE_CLASS: Record<GuideLevel, string> = { green: 'text-accent', amber: 'text-near', orange: 'text-far' }
const STROKE_CLASS: Record<GuideLevel, string> = { green: 'stroke-accent', amber: 'stroke-near', orange: 'stroke-far' }

/** What one camera frame showed, in that frame's pixels. */
interface Reading {
  landmarks: Landmark[] | null
  width: number
  height: number
  guide: GuideState | null
}

const { LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_ELBOW, RIGHT_ELBOW, LEFT_WRIST, RIGHT_WRIST, LEFT_HIP, RIGHT_HIP } = LANDMARK

/** Skeleton lines, and whether each is part of an arm (coloured by the guide) or the torso. */
const BONES: [number, number, boolean][] = [
  [LEFT_SHOULDER, RIGHT_SHOULDER, false],
  [LEFT_SHOULDER, LEFT_HIP, false],
  [RIGHT_SHOULDER, RIGHT_HIP, false],
  [LEFT_HIP, RIGHT_HIP, false],
  [LEFT_SHOULDER, LEFT_ELBOW, true],
  [LEFT_ELBOW, LEFT_WRIST, true],
  [RIGHT_SHOULDER, RIGHT_ELBOW, true],
  [RIGHT_ELBOW, RIGHT_WRIST, true],
]

/**
 * The live pose guide over the camera while the countdown runs (ADR-013): the
 * outline and arms coloured by how far the arms are from the baseline pose, an
 * arrow on the arm to move and a ring once the pose is right. Drawn big enough
 * to read from about 2 m. It only advises: the photo is still taken when the
 * countdown ends, and the photo's own checks decide what happens to it.
 */
export function LiveGuide({ videoRef }: { videoRef: RefObject<HTMLVideoElement | null> }) {
  const { loadHistory } = useSession()
  const [reading, setReading] = useState<Reading | null>(null)

  useEffect(() => {
    let stopped = false
    let frame = 0
    let lastRead = -Infinity
    const readings: ArmReading[] = []

    void (async () => {
      const [models, baseline] = await Promise.all([
        preloadModels(),
        loadHistory()
          .then((history) => history.baselineArmAngleDeg ?? null)
          .catch(() => null),
      ])
      if (stopped) return
      await setMode(models, 'video')
      if (stopped) return

      const read = (now: number) => {
        if (stopped) return
        frame = requestAnimationFrame(read)
        const video = videoRef.current
        if (!video || video.videoWidth === 0 || now - lastRead < 1000 / MAX_READINGS_PER_SECOND) return
        lastRead = now
        const { videoWidth: width, videoHeight: height } = video
        let landmarks: Landmark[] | null
        try {
          landmarks = detectJoints(models, video, now)
        } catch (err) {
          stopped = true
          console.warn('Live pose guide stopped', err)
          return
        }
        const arms = readArms(landmarks, width, height)
        if (arms) readings.push({ t: now, ...arms })
        while (readings.length > 0 && now - readings[0].t > SMOOTHING_MS) readings.shift()
        setReading({ landmarks, width, height, guide: guideFor(smoothArms(readings, now), baseline) })
      }
      frame = requestAnimationFrame(read)
    })().catch((err: unknown) => {
      // The countdown and the photo work without the guide, so it never stops them.
      console.warn('Live pose guide unavailable', err)
    })

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      // Measuring waits for photo mode itself and reports a failure there.
      void preloadModels()
        .then((models) => setMode(models, 'photo'))
        .catch(() => {})
    }
  }, [videoRef, loadHistory])

  const guide = reading?.guide ?? null
  return (
    <>
      <BodyOutline
        lineWidth={1.6}
        className={`drop-shadow-[0_0_3px_rgb(0_0_0_/_0.8)] transition-colors duration-300 ${guide ? OUTLINE_CLASS[guide.level] : 'text-ink'}`}
      />
      {reading?.landmarks && <Skeleton reading={reading} landmarks={reading.landmarks} />}
      {guide?.level === 'green' && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl ring-[12px] ring-accent ring-inset" />}
      <p className="sr-only" aria-live="polite">
        {guideMessage(guide)}
      </p>
    </>
  )
}

/** Joints and bones over the camera picture, mirrored like it, with an arrow on the arm to move. */
function Skeleton({ reading, landmarks }: { reading: Reading; landmarks: Landmark[] }) {
  const { width, height, guide } = reading
  const at = (i: number): Point | null => (isSeen(landmarks[i]) ? { x: landmarks[i].x * width, y: landmarks[i].y * height } : null)
  const stroke = Math.max(width, height) / 110
  const armClass = guide ? STROKE_CLASS[guide.level] : 'stroke-ink'

  let arrow: { from: Point; to: Point } | null = null
  const leftShoulder = at(LEFT_SHOULDER)
  const rightShoulder = at(RIGHT_SHOULDER)
  const elbow = guide?.move ? at(guide.move.arm === 'left' ? LEFT_ELBOW : RIGHT_ELBOW) : null
  if (guide?.move && elbow && leftShoulder && rightShoulder) {
    // Beside the elbow on its outer side, pointing out from the body or back in.
    const centerX = (leftShoulder.x + rightShoulder.x) / 2
    const outward = Math.sign(elbow.x - centerX) || 1
    const length = Math.abs(leftShoulder.x - rightShoulder.x) / 2
    const near = { x: elbow.x + outward * stroke * 2.5, y: elbow.y }
    const far = { x: near.x + outward * length, y: elbow.y }
    arrow = guide.move.direction === 'out' ? { from: near, to: far } : { from: far, to: near }
  }

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 drop-shadow-[0_0_4px_rgb(0_0_0_/_0.9)]"
    >
      <g strokeWidth={stroke} strokeLinecap="round" fill="none">
        {BONES.map(([a, b, isArm]) => {
          const p = at(a)
          const q = at(b)
          if (!p || !q) return null
          return <line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={isArm ? armClass : 'stroke-ink/70'} />
        })}
      </g>
      {arrow && guide && <Arrow {...arrow} stroke={stroke * 1.5} className={STROKE_CLASS[guide.level]} />}
    </svg>
  )
}

function Arrow({ from, to, stroke, className }: { from: Point; to: Point; stroke: number; className: string }) {
  const dir = Math.sign(to.x - from.x)
  const head = stroke * 2.5
  return (
    <g className={className} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
      <polyline points={`${to.x - dir * head},${to.y - head} ${to.x},${to.y} ${to.x - dir * head},${to.y + head}`} />
    </g>
  )
}
