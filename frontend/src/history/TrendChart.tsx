import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { HistoryItem } from '../api/client'
import { useSize } from '../ui/useSize'
import { labelled, ratioAxis } from './chartScale'
import { noiseLabel, shortDate, STATUS_LABEL } from './format'

const LEFT = 44
const RIGHT = 14
const TOP = 14
const BOTTOM = 30

/**
 * Shoulder-to-waist over time: the baseline, the server's noise band and one
 * point per scored check-in (flagged ones are left out by the caller). Moving
 * along the chart picks the nearest check-in; each point is also a button, so
 * it works by touch. For the keyboard the points are one stop, with the arrow
 * keys moving between them, so a long history doesn't take a press per point.
 */
export function TrendChart({
  items,
  baseline,
  noiseThreshold,
  selected = null,
  onHover,
  onSelect,
  className = 'h-64',
}: {
  items: HistoryItem[]
  baseline: number
  /** From the server, so the band always matches the score. */
  noiseThreshold: number
  selected?: HistoryItem | null
  onHover?: (item: HistoryItem | null) => void
  onSelect?: (item: HistoryItem) => void
  className?: string
}) {
  const [ref, { width, height }] = useSize<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)

  const times = items.map((i) => new Date(i.timestamp).getTime())
  const values = items.map((i) => i.shoulderToWaist)
  const axis = ratioAxis(values, baseline, noiseThreshold)
  const tMin = Math.min(...times)
  const tSpan = Math.max(...times) - tMin || 1
  const x = (t: number) => LEFT + 8 + ((t - tMin) / tSpan) * (width - LEFT - RIGHT - 16)
  const y = (v: number) => TOP + ((axis.max - v) / (axis.max - axis.min)) * (height - TOP - BOTTOM)
  const points = items.map((item, i) => ({ item, x: x(times[i]), y: y(values[i]) }))
  const last = points.length - 1

  const first = items[0]
  const latest = items[last]
  const summary =
    `Shoulder-to-waist ratio over ${items.length} check-ins, from ${first.shoulderToWaist.toFixed(2)} on ${shortDate(first.timestamp)} ` +
    `to ${latest.shoulderToWaist.toFixed(2)} on ${shortDate(latest.timestamp)}. ` +
    `The shaded band is ${noiseLabel(noiseThreshold)} around your baseline of ${baseline.toFixed(2)}.`

  function point(index: number | null) {
    setActive(index)
    onHover?.(index === null ? null : items[index])
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return // a finger is scrolling; tapping a point still works
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left
    let nearest = 0
    points.forEach((p, i) => {
      if (Math.abs(p.x - at) < Math.abs(points[nearest].x - at)) nearest = i
    })
    if (nearest !== active) point(nearest)
  }

  const stop = active ?? (selected && items.includes(selected) ? items.indexOf(selected) : last)
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const to = { ArrowLeft: stop - 1, ArrowRight: stop + 1, Home: 0, End: last }[event.key]
    if (to === undefined) return
    event.preventDefault()
    event.currentTarget.querySelectorAll('button')[Math.min(last, Math.max(0, to))].focus()
  }

  const shown = active === null ? null : points[active]

  return (
    <figure>
      <figcaption className="sr-only">{summary}</figcaption>
      <div
        ref={ref}
        role="group"
        aria-label="Check-ins on the chart. Use the arrow keys to move between them."
        className={`relative ${className}`}
        onPointerMove={onMove}
        onPointerLeave={() => point(null)}
        onKeyDown={onKey}
      >
        {width > 0 && (
          <>
            <svg aria-hidden width={width} height={height} className="absolute inset-0 overflow-visible">
              {axis.ticks.map((tick) => (
                <g key={tick}>
                  <line x1={LEFT} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} className="stroke-line/70" />
                  <text x={LEFT - 10} y={y(tick)} dy="0.35em" textAnchor="end" className="numeral fill-faint text-[0.8125rem] tracking-normal">
                    {tick.toFixed(2)}
                  </text>
                </g>
              ))}
              <rect
                x={LEFT}
                width={width - LEFT - RIGHT}
                y={y(baseline * (1 + noiseThreshold))}
                height={y(baseline * (1 - noiseThreshold)) - y(baseline * (1 + noiseThreshold))}
                className="animate-appear fill-deep/18"
              />
              <line x1={LEFT} x2={width - RIGHT} y1={y(baseline)} y2={y(baseline)} strokeDasharray="5 5" className="stroke-deep" />
              <text x={width - RIGHT - 8} y={y(baseline) + 17} textAnchor="end" className="fill-muted text-[0.8125rem]">
                Baseline
              </text>
              {shown && <line x1={shown.x} x2={shown.x} y1={TOP} y2={height - BOTTOM} className="stroke-faint" />}
              <polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                pathLength={1}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                className="draw-path stroke-accent"
              />
              {labelled(
                points.map((p) => p.x),
                76,
              ).map((i) => (
                <text
                  key={i}
                  x={points[i].x}
                  y={height - 8}
                  textAnchor={points[i].x > width - 50 ? 'end' : points[i].x < LEFT + 30 ? 'start' : 'middle'}
                  className="fill-faint text-[0.8125rem]"
                >
                  {shortDate(items[i].timestamp)}
                </text>
              ))}
            </svg>

            {points.map((p, i) => {
              const chosen = p.item === selected
              return (
                <button
                  key={p.item.timestamp}
                  type="button"
                  aria-label={`${shortDate(p.item.timestamp)}: ${p.item.shoulderToWaist.toFixed(2)}, ${STATUS_LABEL[p.item.score.status]}`}
                  aria-pressed={onSelect ? chosen : undefined}
                  tabIndex={i === stop ? 0 : -1}
                  onFocus={() => point(i)}
                  onBlur={() => point(null)}
                  onClick={() => (onSelect ? onSelect(p.item) : point(i))}
                  className="absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
                  style={{ left: p.x, top: p.y }}
                >
                  <span
                    className={`block animate-appear rounded-full transition-transform duration-200 ease-settle ${
                      chosen ? 'size-3.5 bg-accent ring-4 ring-accent/25' : 'size-2.5 border-2 border-accent bg-ground'
                    } ${active === i ? 'scale-140' : ''}`}
                    style={{ animationDelay: `${300 + (i / Math.max(1, last)) * 900}ms` }}
                  />
                </button>
              )
            })}

            {shown && (
              <div
                role="status"
                className="pointer-events-none absolute z-10 rounded-[10px] border border-line bg-raised px-3 py-2 text-sm whitespace-nowrap"
                style={{
                  left: Math.min(Math.max(shown.x, LEFT + 60), width - 70),
                  top: shown.y,
                  transform: `translate(-50%, ${shown.y < 80 ? '1.1rem' : 'calc(-100% - 1.1rem)'})`,
                }}
              >
                <span className="numeral font-semibold tracking-normal text-ink">{shown.item.shoulderToWaist.toFixed(2)}</span>{' '}
                <span className="text-muted">on {shortDate(shown.item.timestamp)}</span>
              </div>
            )}
          </>
        )}
      </div>
    </figure>
  )
}
