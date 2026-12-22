import { OUTLINE_HEAD, OUTLINE_PATHS } from './outline'

/** Where to put the phone and where to stand: upright, chest height, about 2 m apart. */
export function SetupDiagram() {
  return (
    <svg
      viewBox="0 0 320 178"
      role="img"
      aria-label="A phone standing upright at chest height, with a person about two metres in front of it, facing it with arms slightly out"
      className="w-full max-w-md lg:max-w-none"
    >
      <rect width="320" height="178" className="fill-paper" />
      {/* What the camera takes in. */}
      <path d="M56 73 L206 18 V149 Z" className="fill-ground" />
      <line x1="12" x2="308" y1="150" y2="150" strokeWidth="2" className="stroke-ink" />

      {/* Something steady to lean on, and the phone at chest height. */}
      <rect x="33" y="92" width="30" height="58" className="fill-edge" />
      <rect x="42" y="60" width="13" height="32" className="fill-ink" />

      {/* The same outline the camera shows, cut off by the floor line at mid-thigh. */}
      <svg x="206" y="17" width="78" height="133" viewBox="8 9 84 145" preserveAspectRatio="xMidYMax meet">
        <g fill="none" strokeWidth="2.4" strokeLinejoin="round" className="stroke-ink">
          <ellipse {...OUTLINE_HEAD} />
          {OUTLINE_PATHS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </svg>

      <path d="M56 160v8M56 164H245M245 160v8" fill="none" strokeWidth="2" className="stroke-ink" />
      <rect x="110" y="157" width="81" height="14" className="fill-paper" />
      <text x="150.5" y="168.5" textAnchor="middle" className="fill-ink text-[0.8125rem] font-semibold">
        about 2 m
      </text>
    </svg>
  )
}
