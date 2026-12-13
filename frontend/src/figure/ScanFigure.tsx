import { useEffect, useRef } from 'react'
import { motionEnabled } from '../ui/motion'
import { FIGURE_HEIGHT, placeFigure, rowSpans, SHOULDER_Y, WAIST_Y } from './silhouette'

const ROWS = 92
const SCAN_MS = 1700
const CALIPER_MS = 650
const PULSE_EVERY_MS = 7000
const LABEL_GAP = 14
/** Room kept between a name and the edge of the drawing. */
const EDGE = 6
const NAMES = [
  { y: SHOULDER_Y, name: 'Shoulders' },
  { y: WAIST_Y, name: 'Waist' },
]

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3
const bell = (x: number, centre: number, width: number) => Math.exp(-(((x - centre) / width) ** 2))

interface Props {
  /** Shoulder-to-waist ratio the body is drawn at. Changing it morphs the body. */
  ratio: number
  /** A second ratio, drawn as a dotted outline to compare against. */
  ghost?: number | null
  /** accent: a real score. flag: a flagged check-in. quiet: an example or a placeholder. */
  tone?: 'accent' | 'flag' | 'quiet'
  /** Keep sweeping instead of settling, while something is loading. */
  scanning?: boolean
  /** Name the two measured rows next to their lines. */
  labels?: boolean
  /** What the picture shows, for people who can't see it. */
  label: string
  className?: string
}

/**
 * A body made of scan lines, the way LiftLens reads one: row by row, edge to
 * edge. The shoulder and waist rows are drawn at the score's real proportion
 * and marked with calipers; the rest of the body is generic (silhouette.ts).
 * It scans in, breathes, turns towards the pointer and morphs between scores.
 */
export function ScanFigure({ ratio, ghost = null, tone = 'accent', scanning = false, labels = false, label, className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The animation loop reads the latest props from here, so a new score morphs instead of restarting.
  const propsRef = useRef({ ratio, ghost, tone, scanning, labels })
  const redrawRef = useRef<() => void>(() => {})

  useEffect(() => {
    propsRef.current = { ratio, ghost, tone, scanning, labels }
    redrawRef.current()
  }, [ratio, ghost, tone, scanning, labels])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const css = getComputedStyle(document.documentElement)
    const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim()
    const palette = {
      accent: { bright: color('accent'), dim: color('deep') },
      flag: { bright: color('flag'), dim: color('flag') },
      quiet: { bright: color('deep'), dim: color('deep') },
      ink: color('ink'),
    }

    let width = 0
    let height = 0
    let frame = 0
    let visible = true
    let start = performance.now()
    let shown = propsRef.current.ratio
    const pointer = { x: 0, y: -1, near: 0, yaw: 0, inside: false }

    function draw(now: number, still: boolean) {
      if (!ctx || width === 0) return
      const { ratio: target, ghost: compare, tone: t, scanning: busy, labels: named } = propsRef.current
      const { bright, dim } = palette[t]
      const elapsed = now - start

      shown = still ? target : shown + (target - shown) * 0.09
      pointer.near += ((pointer.inside ? 1 : 0) - pointer.near) * 0.08
      const turn = pointer.inside ? pointer.x : Math.sin(now / 3800) * 0.35
      pointer.yaw += (turn - pointer.yaw) * 0.05

      ctx.font = `500 13px ${css.getPropertyValue('--font-sans')}`
      const { scale, centre } = placeFigure(
        width,
        height,
        shown,
        named ? NAMES.map(({ y, name }) => ({ y, width: LABEL_GAP + Math.ceil(ctx.measureText(name).width) + EDGE })) : [],
      )
      const top = (height - FIGURE_HEIGHT * scale) / 2
      const rowGap = (FIGURE_HEIGHT * scale) / (ROWS - 1)

      // How far down the body the scan has come, 0 to 1 and a little beyond.
      const loop = (now / 1500) % 2
      const scanY = still ? 2 : busy ? (loop < 1 ? loop : 2 - loop) : (elapsed / SCAN_MS) * 1.2 - 0.05
      const pulseY = still || busy ? -1 : (((elapsed - SCAN_MS) % PULSE_EVERY_MS) / PULSE_EVERY_MS) * 3 - 0.5

      ctx.clearRect(0, 0, width, height)
      ctx.lineCap = 'round'

      for (let i = 0; i < ROWS; i++) {
        const y = i / (ROWS - 1)
        const open = busy ? 1 : easeOut((scanY - y) / 0.16)
        if (open <= 0) continue
        const fade = 1 - clamp((y - 0.84) / 0.16) ** 1.5
        const lit = busy
          ? bell(y, scanY, 0.09) * 1.1
          : bell(y, scanY, 0.05) + bell(y, pulseY, 0.07) * 0.45 + bell(y, pointer.y, 0.06) * pointer.near * 0.9
        const strength = fade * clamp(0.5 + lit * 0.6, 0, 1) * (busy ? 0.75 : 1)
        // The chest rises and falls; the two measured rows are drawn separately and never move.
        const breath = still ? 1 : 1 + 0.009 * Math.sin(now / 760) * bell(y, 0.36, 0.1)
        const rowY = top + y * FIGURE_HEIGHT * scale

        for (const [left, right] of rowSpans(y, shown)) {
          const middle = (left + right) / 2
          const half = ((right - left) / 2) * open * breath
          const x1 = centre + (middle - half) * scale
          const x2 = centre + (middle + half) * scale
          // Rows sag like rings around a body, and shift with the turn.
          const sag = half * scale * 0.2
          const bend = pointer.yaw * half * scale * 0.55
          const gradient = ctx.createLinearGradient(x1, 0, x2 + 0.01, 0)
          gradient.addColorStop(0, bright)
          gradient.addColorStop(0.14, bright)
          gradient.addColorStop(0.3, dim)
          gradient.addColorStop(0.7, dim)
          gradient.addColorStop(0.86, bright)
          gradient.addColorStop(1, bright)
          ctx.strokeStyle = gradient
          ctx.globalAlpha = clamp(strength * (0.95 + lit * 0.5))
          ctx.lineWidth = clamp(rowGap * 0.34 + lit * 0.9, 1, 3.2)
          ctx.beginPath()
          ctx.moveTo(x1, rowY)
          ctx.quadraticCurveTo(centre + middle * scale + bend, rowY + sag, x2, rowY)
          ctx.stroke()
        }
      }

      if (compare !== null && compare !== undefined && !busy) {
        ctx.globalAlpha = 0.75 * easeOut((elapsed - SCAN_MS) / 600 + (still ? 9 : 0))
        ctx.fillStyle = palette.ink
        for (let i = 0; i < ROWS; i++) {
          const y = i / (ROWS - 1)
          if (y > 0.88) break
          const spans = rowSpans(y, compare)
          if (spans.length === 0) continue
          const rowY = top + y * FIGURE_HEIGHT * scale
          for (const edge of [spans[0][0], spans[spans.length - 1][1]]) {
            ctx.beginPath()
            ctx.arc(centre + edge * scale, rowY, 1.1, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      if (!busy) {
        const opened = still ? 1 : easeOut((elapsed - SCAN_MS * 0.85) / CALIPER_MS)
        if (opened > 0) {
          ctx.globalAlpha = opened
          ctx.strokeStyle = bright
          ctx.lineWidth = 2
          ctx.shadowColor = bright
          ctx.shadowBlur = t === 'quiet' ? 0 : 14
          const rows = [
            { y: SHOULDER_Y, wide: shown },
            { y: WAIST_Y, wide: 1 },
          ]
          for (const row of rows) {
            const rowY = top + row.y * FIGURE_HEIGHT * scale
            const half = (row.wide / 2) * scale * opened
            ctx.beginPath()
            ctx.moveTo(centre - half, rowY)
            ctx.lineTo(centre + half, rowY)
            for (const side of [-half, half]) {
              ctx.moveTo(centre + side, rowY - 7)
              ctx.lineTo(centre + side, rowY + 7)
            }
            ctx.stroke()
          }
          ctx.shadowBlur = 0
          if (named) {
            ctx.globalAlpha = opened * 0.95
            ctx.fillStyle = palette.ink
            ctx.textBaseline = 'middle'
            for (const { y, name } of NAMES) {
              // Beside the widest part of the row, clear of the arm at the waist.
              const spans = rowSpans(y, shown)
              ctx.fillText(name, centre + spans[spans.length - 1][1] * scale + LABEL_GAP, top + y * FIGURE_HEIGHT * scale)
            }
          }
        }
      }
      ctx.globalAlpha = 1
    }

    function loop(now: number) {
      draw(now, false)
      frame = requestAnimationFrame(loop)
    }

    /** Animate only while it can be seen; otherwise draw one finished picture. */
    function run() {
      cancelAnimationFrame(frame)
      if (!motionEnabled()) draw(performance.now(), true)
      else if (visible && !document.hidden) frame = requestAnimationFrame(loop)
    }
    redrawRef.current = () => {
      if (!motionEnabled()) draw(performance.now(), true)
    }

    const resize = new ResizeObserver(([entry]) => {
      const density = Math.min(2, window.devicePixelRatio || 1)
      width = entry.contentRect.width
      height = entry.contentRect.height
      canvas.width = Math.round(width * density)
      canvas.height = Math.round(height * density)
      ctx.setTransform(density, 0, 0, density, 0, 0)
      draw(performance.now(), !motionEnabled()) // resizing clears the canvas; don't leave it blank for a frame
      run()
    })
    resize.observe(canvas)

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      run()
    })
    seen.observe(canvas)

    function onPointer(event: PointerEvent) {
      const box = canvas!.getBoundingClientRect()
      pointer.x = clamp(((event.clientX - box.left) / box.width) * 2 - 1, -1, 1)
      pointer.y = (event.clientY - box.top) / box.height
      pointer.inside = pointer.y > -0.1 && pointer.y < 1.1 && Math.abs(event.clientX - (box.left + box.width / 2)) < box.width
    }
    const onLeave = () => (pointer.inside = false)
    window.addEventListener('pointermove', onPointer, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    document.addEventListener('visibilitychange', run)

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      seen.disconnect()
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', run)
    }
  }, [])

  return <canvas ref={canvasRef} role="img" aria-label={label} className={`block h-full w-full ${className}`} />
}
