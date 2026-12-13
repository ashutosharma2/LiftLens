import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import type { HistoryItem } from '../api/client'
import { mediumDate, STATUS_LABEL } from './format'
import { formatPercent } from './trend'

/** A check-in as two bars, shoulders over waist, at their measured proportion. */
export function TaperGlyph({ ratio, flagged = false }: { ratio: number; flagged?: boolean }) {
  const waist = 18
  const bar = `h-[3px] rounded-full transition-transform duration-300 ease-settle group-hover:scale-x-115 ${flagged ? 'bg-flag' : 'bg-accent'}`
  return (
    <span aria-hidden className="flex w-12 shrink-0 flex-col items-center gap-1.5">
      <span className={bar} style={{ width: waist * Math.min(ratio, 2.6) }} />
      <span className="h-[3px] w-[21px] rounded-full bg-line" />
      <span className={bar} style={{ width: waist }} />
    </span>
  )
}

/** One check-in in a list, leading to its report. */
export function CheckInRow({ item, number, earlierMethod = false }: { item: HistoryItem; number: number; earlierMethod?: boolean }) {
  const { status, value } = item.score
  const scored = status !== 'baseline' && status !== 'flagged'
  return (
    <li>
      <Link
        to={`/check-ins/${number}`}
        viewTransition
        className={`group -mx-3 flex items-center gap-4 rounded-[10px] px-3 py-3.5 transition-colors hover:bg-surface ${earlierMethod ? 'opacity-60' : ''}`}
      >
        {/* The smallest phones need its room for the date and status. */}
        <span className="max-[22.5rem]:hidden">
          <TaperGlyph ratio={item.shoulderToWaist} flagged={status === 'flagged'} />
        </span>
        <span className="numeral w-14 text-xl font-semibold">{item.shoulderToWaist.toFixed(2)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-ink">{mediumDate(item.timestamp)}</span>
          <span className={`block truncate text-sm ${status === 'flagged' ? 'text-flag' : 'text-faint'}`}>
            {earlierMethod ? 'Earlier measuring method' : STATUS_LABEL[status]}
          </span>
        </span>
        {scored && (
          <span className={`numeral text-sm font-medium tracking-normal ${status === 'no_clear_change' ? 'text-muted' : 'text-accent'}`}>
            {formatPercent(value)}
          </span>
        )}
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-faint transition-transform duration-300 ease-settle group-hover:translate-x-1 group-hover:text-ink"
        />
      </Link>
    </li>
  )
}
