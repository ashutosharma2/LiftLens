import { OUTLINE_HEAD, OUTLINE_PATHS } from './outline'

/**
 * Front-facing body guide, head to mid-thigh, arms slightly away from the body.
 * Drawn in a 100 x 160 box and centred over the camera picture or photo.
 * `lineWidth` is in box units, so it scales with the picture (0.8 is about
 * 2.7 px on a phone). The live camera uses a thicker line so it can be seen
 * from about 2 m away.
 */
export function BodyOutline({ className = '', lineWidth = 0.8 }: { className?: string; lineWidth?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 160"
      preserveAspectRatio="xMidYMid meet"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <g fill="none" stroke="currentColor" strokeWidth={lineWidth} strokeDasharray="2.5 1.5">
        <ellipse {...OUTLINE_HEAD} />
        {OUTLINE_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  )
}
