import { FIGURE_HEIGHT, rowSpans } from '../figure/silhouette'

const FLOOR = 150
const BODY_X = 262
const BODY_SCALE = 30
const ROWS = 34

/** Where to put the phone and where to stand: upright, chest height, about 2 m apart. */
export function SetupDiagram() {
  const top = FLOOR - 8 - FIGURE_HEIGHT * BODY_SCALE
  return (
    <svg
      viewBox="0 0 320 178"
      role="img"
      aria-label="A phone standing upright at chest height, with a person about two metres in front of it, facing it with arms slightly out"
      className="w-full max-w-md lg:max-w-none"
    >
      <line x1="8" x2="312" y1={FLOOR} y2={FLOOR} className="stroke-line" strokeWidth="1.5" strokeLinecap="round" />

      {/* Something steady to lean on, and the phone at chest height. */}
      <path d="M34 150 V92 H62 V150" className="fill-surface stroke-line" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="42" y="62" width="12" height="30" rx="3" className="fill-raised stroke-ink" strokeWidth="1.5" />
      <circle cx="50" cy="68" r="1.4" className="fill-accent" />

      {/* What the camera takes in. */}
      <path d={`M56 72 L${BODY_X - 44} ${top - 4} V${FLOOR - 12} Z`} className="animate-loading fill-accent/8" />

      {Array.from({ length: ROWS }, (_, i) => {
        const y = i / (ROWS - 1)
        return rowSpans(y, 1.65).map(([left, right]) => (
          <line
            key={`${i} ${left}`}
            x1={BODY_X + left * BODY_SCALE}
            x2={BODY_X + right * BODY_SCALE}
            y1={top + y * FIGURE_HEIGHT * BODY_SCALE}
            y2={top + y * FIGURE_HEIGHT * BODY_SCALE}
            strokeWidth="1.5"
            strokeLinecap="round"
            className="animate-caliper stroke-accent [transform-box:fill-box] [transform-origin:center]"
            style={{ animationDelay: `${300 + i * 22}ms` }}
          />
        ))
      })}

      <line x1="56" x2={BODY_X - 22} y1="166" y2="166" strokeDasharray="4 3" strokeWidth="1.5" className="animate-dash stroke-muted" />
      <text x={(56 + BODY_X - 22) / 2} y="162" textAnchor="middle" className="fill-ink text-[0.8125rem] font-medium">
        about 2 m
      </text>
    </svg>
  )
}
