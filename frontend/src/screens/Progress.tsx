import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { History, HistoryItem } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { CheckInRow } from '../history/CheckInRow'
import { mediumDate, noiseLabel } from '../history/format'
import { baselineOf, checkInNumber, comparable, scoreBetween } from '../history/report'
import { TrendChart } from '../history/TrendChart'
import { posterInput } from '../poster/design'
import { Poster } from '../poster/Poster'
import { ChangeGauge } from '../score/ChangeGauge'
import { buttonClass } from '../ui/buttonClass'
import { Rule, Skeleton } from '../ui/kit'
import { LoadError } from './LoadError'

/** Every check-in over time, with any two of them side by side. */
export function Progress() {
  const { history, error } = useSession()

  return (
    <>
      <title>Progress | LiftLens</title>
      <header className="pt-6 pb-8 sm:pt-10">
        <h1 className="heading">Progress</h1>
        {history && history.measurements.length > 0 && (
          <p className="mt-3 max-w-xl leading-relaxed text-muted">
            The light band is {noiseLabel(history.noiseThreshold)} around your baseline, about as much as repeat photos of the same body vary. A
            check-in has to land outside it to count as a change.
          </p>
        )}
      </header>

      {error && !history ? (
        <LoadError message={error} />
      ) : !history ? (
        <div role="status">
          <span className="sr-only">Loading your progress</span>
          <Skeleton className="h-96 w-full" />
        </div>
      ) : history.measurements.length === 0 ? (
        <Empty />
      ) : (
        <>
          {comparable(history).length >= 2 ? (
            <Comparison history={history} />
          ) : (
            <p className="max-w-lg leading-relaxed">The chart needs two check-ins that count. It appears here after your next one.</p>
          )}
          <AllCheckIns history={history} />
        </>
      )}
    </>
  )
}

/** The chart, and under it two check-ins side by side. Choosing a point on the chart changes the second one. */
function Comparison({ history }: { history: History }) {
  const items = comparable(history)
  const baseline = items.find((m) => m.isBaseline) ?? items[0]
  const [from, setFrom] = useState<HistoryItem>(baseline)
  const [to, setTo] = useState<HistoryItem>(items[items.length - 1])

  const score = scoreBetween(history, from, to)
  const against = from === baselineOf(history, to) ? 'your baseline' : 'your previous check-in'

  return (
    <section aria-label="Compare check-ins">
      <TrendChart
        items={items}
        baseline={baseline.shoulderToWaist}
        noiseThreshold={history.noiseThreshold}
        selected={to}
        onSelect={setTo}
        className="h-72 lg:h-96"
      />

      <div className="mt-14">
        <Rule />
        <h2 className="pt-6 text-xl">Compare two check-ins</h2>
        <div className="mt-5 grid gap-x-14 gap-y-8 lg:grid-cols-[30rem_1fr]">
          <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-x-3 sm:gap-x-4">
            <Side label="From" history={history} items={items} value={from} onChange={setFrom} />
            <button
              type="button"
              onClick={() => {
                setFrom(to)
                setTo(from)
              }}
              aria-label="Swap the two check-ins"
              className="mt-7.5 flex size-12 items-center justify-center border-2 border-ink hover:bg-paper max-sm:w-9"
            >
              <ArrowLeftRight aria-hidden className="size-4" />
            </button>
            <Side label="To" history={history} items={items} value={to} onChange={setTo} />
          </div>

          <div aria-live="polite" className="max-w-xl lg:pt-7.5">
            {score ? (
              <>
                <ChangeGauge score={score} noiseThreshold={history.noiseThreshold} from={against} />
                <p className="mt-6 leading-relaxed">{score.explanation}</p>
              </>
            ) : (
              <p className="leading-relaxed">
                {from === to
                  ? 'Choose two different check-ins to compare them.'
                  : 'LiftLens scores a check-in against your baseline and against the one before it. This pair is neither, so there are two readings here and no verdict.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/** One side of the comparison: which check-in, and its poster. */
function Side({
  label,
  history,
  items,
  value,
  onChange,
}: {
  label: string
  history: History
  items: HistoryItem[]
  value: HistoryItem
  onChange: (item: HistoryItem) => void
}) {
  return (
    <div className="min-w-0">
      <label className="block">
        <span className="text-sm font-semibold">{label}</span>
        <select
          value={value.timestamp}
          onChange={(e) => onChange(items.find((i) => i.timestamp === e.target.value)!)}
          className="mt-1.5 block h-12 w-full border border-edge bg-paper px-2 text-base hover:border-ink"
        >
          {[...items].reverse().map((item) => (
            <option key={item.timestamp} value={item.timestamp}>
              {mediumDate(item.timestamp)}
            </option>
          ))}
        </select>
      </label>
      <Poster
        {...posterInput(value, checkInNumber(history, value))}
        label={`${mediumDate(value.timestamp)}: ${value.shoulderToWaist.toFixed(2)}`}
        className="mt-3"
      />
    </div>
  )
}

function AllCheckIns({ history }: { history: History }) {
  return (
    <section className="mt-14">
      <Rule />
      <h2 className="pt-6 text-xl">All check-ins</h2>
      <ol reversed className="mt-3 divide-y divide-line">
        {[...history.measurements].reverse().map((item) => (
          <CheckInRow key={item.timestamp} history={history} item={item} />
        ))}
      </ol>
    </section>
  )
}

function Empty() {
  return (
    <div className="max-w-lg">
      <p className="text-lg leading-relaxed">
        Nothing to compare yet. Your first check-in sets your baseline, and from the second one on this page shows how far you've moved from it.
      </p>
      <Link to="/check-in" className={buttonClass('primary', 'mt-6')}>
        New check-in
      </Link>
    </div>
  )
}
