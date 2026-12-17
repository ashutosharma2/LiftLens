import { useState } from 'react'
import { Link } from 'react-router'
import type { History, HistoryItem } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { ScanFigure } from '../figure/ScanFigure'
import { CheckInRow } from '../history/CheckInRow'
import { daysAgo, greeting, noiseLabel } from '../history/format'
import { checkInNumber, comparable } from '../history/report'
import { changeHeadline, latestSinceLast } from '../history/trend'
import { TrendChart } from '../history/TrendChart'
import { ChangeGauge } from '../score/ChangeGauge'
import { buttonClass } from '../ui/buttonClass'
import { Notice, Rule, Skeleton } from '../ui/kit'
import { RollingNumber } from '../ui/RollingNumber'
import { LoadError } from './LoadError'

/** Drawn when there's no score to draw: a plain body, never presented as the user's. */
const EXAMPLE_RATIO = 1.55
const RECENT = 4

/** Where things stand now: the latest score, what changed, and the next step. */
export function Overview() {
  const { history, error, profile } = useSession()
  const latest = history?.measurements.at(-1) ?? null
  const [now] = useState(() => new Date())

  return (
    <>
      <title>Overview | LiftLens</title>
      <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <div className="flex flex-col justify-center py-10 lg:py-14">
          <h1 className="text-title leading-tight">{greeting(now, profile.name)}</h1>
          {history && latest && <p className="mt-1.5 text-muted">Your last check-in was {daysAgo(latest.timestamp, now)}.</p>}
          {history && !latest && <p className="mt-1.5 text-muted">Take your first check-in and this page becomes yours.</p>}

          <div className="mt-8 lg:mt-12">
            {error && !history ? (
              <LoadError message={error} />
            ) : !history ? (
              <ScoreSkeleton />
            ) : latest ? (
              <LatestScore history={history} latest={latest} />
            ) : (
              <FirstSteps />
            )}
          </div>
        </div>

        {/* On phones the figure sits behind the top of the page's second half, cut at the hips. */}
        <div className="relative -mx-5 h-[26rem] sm:mx-0 lg:order-none lg:h-auto">
          <div className="absolute inset-0 py-4 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:py-10">
            <ScanFigure
              ratio={latest?.shoulderToWaist ?? EXAMPLE_RATIO}
              tone={latest ? (latest.score.status === 'flagged' ? 'flag' : 'accent') : 'quiet'}
              scanning={!history && !error}
              labels={Boolean(latest)}
              label={
                latest
                  ? `A body drawn from your latest score: shoulders ${latest.shoulderToWaist.toFixed(2)} times as wide as the waist. Only those two widths are measured.`
                  : 'An example body made of scan lines'
              }
            />
          </div>
        </div>
      </div>

      {history && latest && <Below history={history} />}
    </>
  )
}

function LatestScore({ history, latest }: { history: History; latest: HistoryItem }) {
  const flagged = latest.score.status === 'flagged'
  const isBaseline = latest.score.status === 'baseline'
  return (
    <>
      <p className="text-lg text-muted">Shoulder to waist</p>
      <div style={{ viewTransitionName: 'score' }} className="-ml-[0.5rem] w-fit sm:-ml-3">
        <RollingNumber
          value={latest.shoulderToWaist.toFixed(2)}
          className={`text-score font-semibold ${flagged ? 'text-flag' : 'text-ink'}`}
        />
      </div>
      <p className="mt-4 max-w-[34rem] text-lg leading-relaxed text-muted">{latest.score.explanation}</p>

      {flagged ? (
        <div className="mt-6 max-w-lg">
          <Notice tone="flag">
            {/* The shoulder outline passed, so the server flagged the arm angle (ADR-013). */}
            {latest.shoulderCheck === 'ok'
              ? 'Next time, hold your arms the way you did in your baseline and the check-in will count. The camera’s guide turns green when they match.'
              : 'Retake it with your arms slightly away from your sides and the next one will count.'}
          </Notice>
        </div>
      ) : (
        <div className="mt-8 max-w-xl">
          <ChangeGauge score={latest.score} noiseThreshold={history.noiseThreshold} from="your baseline" />
          {isBaseline && (
            <p className="mt-4 text-sm leading-relaxed text-faint">
              This is your baseline. Later check-ins are compared with it, and a change has to leave the {noiseLabel(history.noiseThreshold)}{' '}
              band before it counts.
            </p>
          )}
        </div>
      )}

      <div className="mt-10 flex flex-wrap gap-3">
        <Link to="/check-in" viewTransition className={buttonClass()}>
          New check-in
        </Link>
        <Link to={`/check-ins/${checkInNumber(history, latest)}`} viewTransition className={buttonClass('secondary')}>
          Open the report
        </Link>
      </div>
    </>
  )
}

/** Trend and recent check-ins, under the fold on large screens. */
function Below({ history }: { history: History }) {
  const scored = comparable(history)
  const since = latestSinceLast(scored)
  const baseline = scored.find((m) => m.isBaseline) ?? scored[0]
  const recent = history.measurements.slice(-RECENT).reverse()

  return (
    <section className="pt-6 lg:pt-10">
      <Rule />
      <div className="grid grid-cols-1 gap-12 pt-10 lg:grid-cols-[1.6fr_1fr] lg:gap-16">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="text-xl">Your trend</h2>
            {scored.length >= 2 && (
              <Link to="/progress" viewTransition className="-my-3 flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
                Explore progress
              </Link>
            )}
          </div>
          {scored.length >= 2 ? (
            <>
              {since && (
                <p className="mt-2 text-muted">
                  <span className="numeral font-semibold tracking-normal text-ink">{changeHeadline(since.since)}</span> since your previous
                  check-in
                </p>
              )}
              <div className="mt-6">
                <TrendChart
                  items={scored}
                  baseline={baseline.shoulderToWaist}
                  noiseThreshold={history.noiseThreshold}
                  selected={scored.at(-1)}
                />
              </div>
            </>
          ) : (
            <p className="mt-3 max-w-md leading-relaxed text-muted">
              A trend needs two check-ins that count. It appears here after your next one.
            </p>
          )}
        </div>

        <div>
          <h2 className="text-xl">Recent check-ins</h2>
          <ul className="mt-3 divide-y divide-line/60">
            {recent.map((item) => (
              <CheckInRow
                key={item.timestamp}
                item={item}
                number={checkInNumber(history, item)}
                earlierMethod={item.methodVersion !== history.currentMethodVersion}
              />
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function FirstSteps() {
  const steps = [
    { title: 'Prop up your phone', text: 'Upright, at chest height, about 2\u00a0m away.' },
    { title: 'Take three photos', text: 'A countdown gives you ten seconds to get into place each time.' },
    { title: 'Get your baseline', text: 'Every later check-in is compared with this one, and only with you.' },
  ]
  return (
    <>
      <ol className="max-w-lg space-y-6">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-5">
            <span className="numeral w-8 shrink-0 text-4xl leading-none font-semibold text-deep">{i + 1}</span>
            <div>
              <h2 className="text-lg">{step.title}</h2>
              <p className="mt-0.5 leading-relaxed text-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link to="/check-in" viewTransition className={buttonClass('primary', 'mt-10')}>
        Take your first check-in
      </Link>
      <p className="mt-4 text-sm text-faint">Photos are measured on this device and never uploaded.</p>
    </>
  )
}

function ScoreSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading your latest check-in</span>
      <Skeleton className="h-5 w-36" />
      <Skeleton className="mt-4 h-[calc(var(--text-score)*0.8)] w-full max-w-md" />
      <Skeleton className="mt-8 h-5 w-full max-w-lg" />
      <Skeleton className="mt-3 h-5 w-2/3 max-w-sm" />
      <Skeleton className="mt-10 h-11 w-40" />
    </div>
  )
}
