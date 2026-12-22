import { type Colour, HEIGHT, posterDesign, type PosterInput, type Strip, WIDTH } from './design'

const FILL: Record<Colour, string> = {
  paper: 'fill-paper',
  ink: 'fill-ink',
  red: 'fill-red',
  blue: 'fill-blue',
  yellow: 'fill-yellow',
}
const STROKE: Record<Colour, string> = {
  paper: 'stroke-paper',
  ink: 'stroke-ink',
  red: 'stroke-red',
  blue: 'stroke-blue',
  yellow: 'stroke-yellow',
}
const TICK = { whole: 1, half: 0.42, tenth: 0.24 }

/**
 * A check-in as a poster: its ratio, and the two measured widths as strips of
 * tape drawn to scale. `labelled` names the strips, for posters big enough to
 * read them on. Pass no `label` where the text beside the poster says it all.
 */
export function Poster({ labelled = false, label, className = '', ...input }: PosterInput & { labelled?: boolean; label?: string; className?: string }) {
  const { ground, strips, change, number, strike } = posterDesign(input)
  const { x, y, scale, turned } = number
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block h-auto w-full ${className}`}
    >
      <rect width={WIDTH} height={HEIGHT} className={FILL[ground]} />
      {[strips.shoulders, strips.waist].map((strip) => (
        <Tape key={strip.label} strip={strip} colour={strips.colour} ground={ground} outlined={strips.outlined} labelled={labelled} />
      ))}
      {change?.pieces.map((piece, i) =>
        change.missing ? (
          <rect key={i} {...piece} fill="none" strokeWidth="2" strokeDasharray="5 4" className={STROKE[change.colour]} />
        ) : (
          <rect key={i} {...piece} className={FILL[change.colour]} />
        ),
      )}
      <g transform={`translate(${x} ${y})${turned ? ' rotate(-90)' : ''} scale(${scale})`} className={FILL[number.colour]}>
        {number.digits.map((digit, i) => (
          <path key={i} d={digit.d} transform={`translate(${digit.x} 0)`} />
        ))}
      </g>
      {strike && <path d="M4 74 C70 34 120 84 176 62 S262 26 296 34" fill="none" strokeWidth="11" className={STROKE[strike]} />}
    </svg>
  )
}

function Tape({ strip, colour, ground, outlined, labelled }: { strip: Strip; colour: Colour; ground: Colour; outlined: boolean; labelled: boolean }) {
  const { x, y, width, height, ticks, label } = strip
  // Paper on red is too faint for text this small.
  const name = ground === 'red' ? 'ink' : colour
  return (
    <>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        {...(outlined ? { fill: 'none', strokeWidth: 2, strokeDasharray: '7 5' } : {})}
        className={outlined ? STROKE[colour] : FILL[colour]}
      />
      <path
        d={ticks.map(({ at, size }) => `M${x + at} ${y}v${height * TICK[size]}`).join('')}
        fill="none"
        strokeWidth="1.5"
        className={STROKE[outlined ? colour : ground]}
      />
      {labelled && (
        <text x={x + width / 2} y={y - 8} textAnchor="middle" className={`text-[13px] font-semibold ${FILL[name]}`}>
          {label}
        </text>
      )}
    </>
  )
}
