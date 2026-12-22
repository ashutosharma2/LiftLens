import { Link } from 'react-router'
import type { History, HistoryItem } from '../api/client'
import { posterInput } from '../poster/design'
import { Poster } from '../poster/Poster'
import { mediumDate } from './format'
import { checkInNumber } from './report'
import { formatPercent } from './trend'
import { caption } from './words'

/** One check-in in a list, leading to its report. */
export function CheckInRow({ history, item }: { history: History; item: HistoryItem }) {
  const number = checkInNumber(history, item)
  const { status, value } = item.score
  const compared = status !== 'baseline' && status !== 'flagged'
  return (
    <li>
      <Link to={`/check-ins/${number}`} className="-mx-3 flex items-center gap-4 px-3 py-2.5 hover:bg-paper">
        <Poster {...posterInput(item, number)} className="max-w-9 shrink-0" />
        <span className="min-w-0 flex-1 sm:flex sm:gap-4">
          <span className="block font-semibold sm:w-32">{mediumDate(item.timestamp)}</span>
          <span className="block truncate text-muted">{caption(history, item)}</span>
        </span>
        <span className="numeral text-lg font-bold">{item.shoulderToWaist.toFixed(2)}</span>
        <span className="numeral w-14 text-right text-muted">{compared ? formatPercent(value) : ''}</span>
      </Link>
    </li>
  )
}
