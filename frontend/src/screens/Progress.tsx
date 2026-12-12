import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { History, HistoryItem } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { ScanFigure } from '../figure/ScanFigure'
import { CheckInRow } from '../history/CheckInRow'
import { mediumDate, noiseLabel } from '../history/format'
import { baselineOf, checkInNumber, comparable, scoreBetween } from '../history/report'
import { TrendChart } from '../history/TrendChart'
import { ChangeGauge } from '../score/ChangeGauge'
import { buttonClass } from '../ui/buttonClass'
import { Rule, Skeleton } from '../ui/kit'
import { RollingNumber } from '../ui/RollingNumber'
import { LoadError } from './LoadError'

/** Every check-in over time, with any two of them side by side. */
export function Progress() {
  const { history, error } = useSession()

  return (
    <>
      <title>Progress | LiftLens</title>
      <header className="py-10 lg:pt-14">
        <h1 className="text-title leading-tight">Progress</h1>
        <p className="mt-1.5 max-w-xl text-muted">
          {history
            ? `Measured against your own baseline. Changes inside the ${noiseLabel(history.noiseThreshold)} band are what repeat photos vary by on their own.`
            : 'Measured against your own baseline.'}
        </p>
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
            <p className="max-w-lg leading-relaxed text-muted">
              Your progress chart needs two check-ins that count. It appears here after your next one.
            </p>
          )}
          <AllCheckIns history={history} />
        </>
      )}
    </>
  )
}

/**
 * Chart, figure and readout are one instrument: moving along the chart morphs
 * the figure, and choosing a point puts it side by side with the starting one.
 */
function Comparison({ history }: { history: History }) {
  const items = comparable(history)
  const baseline = items.find((m) => m.isBaseline) ?? items[0]
  const [from, setFrom] = useState<HistoryItem>(baseline)
  const [to, setTo] = useState<HistoryItem>(items[items.length - 1])
  const [hovered, setHovered] = useState<HistoryItem | null>(null)

  const score = scoreBetween(history, from, to)
  const against = from === baselineOf(history, to) ? 'your baseline' : 'your previous check-in'

  return (
    <section aria-label="Compare check-ins">
      <TrendChart
        items={items}
        baseline={baseline.shoulderToWaist}
        noiseThreshold={history.noiseThreshold}
        selected={to}
        onHover={setHovered}
        onSelect={setTo}
        className="h-72 lg:h-96"
      />

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
        <div>
          <h2 className="text-xl">Compare two check-ins</h2>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <Picker label="From" items={items} value={from} onChange={setFrom} />
            <button
              type="button"
              onClick={() => {
                setFrom(to)
                setTo(from)
              }}
              aria-label="Swap the two check-ins"
              className={buttonClass('secondary', 'group px-3.5')}
            >
              <ArrowLeftRight aria-hidden className="size-4 transition-transform duration-300 ease-settle group-hover:rotate-180" />
            </button>
            <Picker label="To" items={items} value={to} onChange={setTo} />
          </div>

          <dl className="mt-10 flex flex-wrap items-end gap-x-14 gap-y-6">
            <div>
              <dt className="text-sm text-muted">{mediumDate(from.timestamp)}</dt>
              <dd className="mt-1">
                <RollingNumber value={from.shoulderToWaist.toFixed(2)} className="text-6xl font-semibold text-faint" />
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{mediumDate(to.timestamp)}</dt>
              <dd className="mt-1">
                <RollingNumber value={to.shoulderToWaist.toFixed(2)} className="text-6xl font-semibold text-ink" />
              </dd>
            </div>
          </dl>

          <div className="mt-8 min-h-44 max-w-xl">
            {score ? (
              <div key={`${from.timestamp} ${to.timestamp}`} className="animate-appear">
                <ChangeGauge score={score} noiseThreshold={history.noiseThreshold} from={against} />
                <p className="mt-5 leading-relaxed text-muted">{score.explanation}</p>
              </div>
            ) : (
              <p className="leading-relaxed text-muted">
                {from === to
                  ? 'Choose two different check-ins to compare them.'
                  : 'LiftLens scores a check-in against your baseline and against the one before it. This pair is neither, so it shows the two readings without a verdict.'}
              </p>
            )}
          </div>
        </div>

        <figure>
          <div className="h-[26rem] lg:h-[32rem]">
            <ScanFigure
              ratio={(hovered ?? to).shoulderToWaist}
              ghost={from.shoulderToWaist}
              label={`Two bodies drawn from the scores: ${from.shoulderToWaist.toFixed(2)} as a dotted outline, ${(hovered ?? to).shoulderToWaist.toFixed(2)} filled in`}
            />
          </div>
          <figcaption className="mt-3 text-center text-sm text-faint">
            Lines: {mediumDate((hovered ?? to).timestamp)}. Dots: {mediumDate(from.timestamp)}.
          </figcaption>
        </figure>
      </div>
    </section>
  )
}

function Picker({
  label,
  items,
  value,
  onChange,
}: {
  label: string
  items: HistoryItem[]
  value: HistoryItem
  onChange: (item: HistoryItem) => void
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-muted">{label}</span>
      <select
        value={value.timestamp}
        onChange={(e) => onChange(items.find((i) => i.timestamp === e.target.value)!)}
        className="mt-1.5 block min-h-11 rounded-[10px] border border-line bg-surface px-3 text-[0.9375rem] text-ink transition-colors hover:border-deep"
      >
        {[...items].reverse().map((item) => (
          <option key={item.timestamp} value={item.timestamp}>
            {mediumDate(item.timestamp)}
            {item.isBaseline ? ' (baseline)' : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

function AllCheckIns({ history }: { history: History }) {
  return (
    <section className="mt-16">
      <Rule />
      <h2 className="pt-10 text-xl">All check-ins</h2>
      <ol reversed className="mt-3 divide-y divide-line/60">
        {[...history.measurements].reverse().map((item) => (
          <CheckInRow
            key={item.timestamp}
            item={item}
            number={checkInNumber(history, item)}
            earlierMethod={item.methodVersion !== history.currentMethodVersion}
          />
        ))}
      </ol>
    </section>
  )
}

function Empty() {
  return (
    <div className="max-w-lg">
      <h2 className="text-xl">Nothing to compare yet</h2>
      <p className="mt-2 leading-relaxed text-muted">
        Your first check-in sets your baseline. From the second one on, this page shows how far you've moved from it.
      </p>
      <Link to="/check-in" viewTransition className={buttonClass('primary', 'mt-6')}>
        Take your first check-in
      </Link>
    </div>
  )
}
