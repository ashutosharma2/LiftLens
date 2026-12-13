import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import type { History, HistoryItem, Score } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { BodyMap } from '../history/BodyMap'
import { longDate, mediumDate, noiseLabel, STATUS_LABEL } from '../history/format'
import { baselineOf, checkInAt, checkInNumber, inputRows, previousScored } from '../history/report'
import { ChangeGauge } from '../score/ChangeGauge'
import { buttonClass } from '../ui/buttonClass'
import { Notice, Rule, Skeleton } from '../ui/kit'
import { RollingNumber } from '../ui/RollingNumber'
import { LoadError } from './LoadError'

/** One check-in in full: the score, what it's compared with, and how it was worked out. */
export function Report() {
  const { number } = useParams()
  const { history, error } = useSession()

  if (error && !history) {
    return (
      <div className="py-14">
        <LoadError message={error} />
      </div>
    )
  }
  if (!history) {
    return (
      <div role="status" className="py-14">
        <span className="sr-only">Loading this check-in</span>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-8 h-48 w-full max-w-md" />
        <Skeleton className="mt-10 h-64 w-full" />
      </div>
    )
  }

  const item = checkInAt(history, number)
  if (!item) {
    return (
      <div className="max-w-lg py-14">
        <h1 className="text-title">There's no check-in {number}</h1>
        <p className="mt-2 text-muted">You have {history.measurements.length} so far.</p>
        <Link to="/progress" viewTransition className={buttonClass('secondary', 'mt-6')}>
          See all check-ins
        </Link>
      </div>
    )
  }
  return <Found history={history} item={item} />
}

function Found({ history, item }: { history: History; item: HistoryItem }) {
  const location = useLocation()
  const justSaved = (location.state as { saved?: boolean } | null)?.saved === true
  const number = checkInNumber(history, item)
  const total = history.measurements.length
  const { status } = item.score
  const flagged = status === 'flagged'
  const earlierMethod = item.methodVersion !== history.currentMethodVersion
  const baseline = baselineOf(history, item)
  const previous = previousScored(history, item)

  return (
    <article className="py-10 lg:py-14">
      <title>{`Check-in ${number} | LiftLens`}</title>
      {justSaved && (
        <div className="mb-8 max-w-xl">
          <Notice tone={flagged ? 'flag' : 'info'}>
            {flagged ? 'Saved as flagged. It stays in your history but won’t count towards progress.' : 'Saved to your history.'}
          </Notice>
        </div>
      )}

      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="text-title leading-tight">Check-in {number}</h1>
          <p className="mt-1.5 text-muted">{longDate(item.timestamp)}</p>
        </div>
        <nav aria-label="Other check-ins" className="flex gap-2">
          <Step to={number - 1} disabled={number === 1} label="Earlier check-in" icon={ChevronLeft} />
          <Step to={number + 1} disabled={number === total} label="Later check-in" icon={ChevronRight} />
        </nav>
      </header>

      {/* Keyed, so moving to the next report plays its entrance again. The header isn't: the arrow just pressed keeps the focus. */}
      <div key={item.timestamp}>
        <div className="mt-8 grid items-end gap-x-16 gap-y-8 lg:mt-10 lg:grid-cols-[auto_1fr]">
          <div>
            <p className="text-lg text-muted">Shoulder to waist</p>
            <div style={{ viewTransitionName: 'score' }} className="-ml-[0.5rem] w-fit sm:-ml-3">
              <RollingNumber
                value={item.shoulderToWaist.toFixed(2)}
                className={`text-score font-semibold ${flagged ? 'text-flag' : 'text-ink'}`}
              />
            </div>
          </div>
          <div className="max-w-xl pb-3">
            <p className={`text-lg font-semibold ${flagged ? 'text-flag' : 'text-ink'}`}>{STATUS_LABEL[status]}</p>
            <p className="mt-1.5 text-lg leading-relaxed text-muted">{item.score.explanation}</p>
            {earlierMethod && (
              <p className="mt-3 text-sm leading-relaxed text-faint">
                Measured with an earlier method, so it isn't compared with newer check-ins.
              </p>
            )}
          </div>
        </div>

        {!flagged && (
          <section aria-label="Comparison" className="mt-14">
            <Rule />
            <div className="grid gap-14 pt-10 lg:grid-cols-2 lg:gap-20">
              {status === 'baseline' ? (
                <div className="max-w-xl">
                  <h2 className="text-xl">This is your baseline</h2>
                  <p className="mt-1.5 mb-6 leading-relaxed text-muted">Later check-ins are placed on this scale, starting from the middle.</p>
                  <ChangeGauge score={item.score} noiseThreshold={history.noiseThreshold} from="your baseline" />
                </div>
              ) : (
                <>
                  <Change title="Since your baseline" date={baseline?.timestamp} score={item.score} history={history} from="your baseline" />
                  {item.sinceLast && (
                    <Change
                      title="Since your previous check-in"
                      date={previous?.timestamp}
                      score={item.sinceLast}
                      history={history}
                      from="your previous check-in"
                    />
                  )}
                </>
              )}
            </div>
          </section>
        )}

        <section className="mt-16">
          <Rule />
          <h2 className="pt-10 text-xl">What was measured</h2>
          <p className="mt-1.5 max-w-xl leading-relaxed text-muted">Two widths, averaged over three front photos. Nothing else is scored.</p>
          <div className="mt-8">
            <BodyMap ratio={item.shoulderToWaist} score={item.score} />
          </div>
        </section>

        <section className="mt-16">
          <Rule />
          <div className="grid gap-12 pt-10 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2 className="text-xl">Check the sum yourself</h2>
              <p className="mt-4 rounded-[10px] bg-surface px-4 py-3 leading-relaxed text-ink">{item.score.formula}</p>
              <dl className="mt-4 divide-y divide-line/60">
                {inputRows(item.score).map(({ label, value }) => (
                  <div key={label} className="flex justify-between gap-6 py-3">
                    <dt className="text-muted">{label}</dt>
                    <dd className="numeral font-medium tracking-normal">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="max-w-xl">
              <h2 className="text-xl">How sure is it?</h2>
              <p className="mt-4 leading-relaxed text-muted">
                Photos of an unchanged body still vary with stance, distance and light. In repeat check-ins that came to about{' '}
                {noiseLabel(history.noiseThreshold)}, so a smaller change is reported as no clear change.
              </p>
              <p className="mt-3 leading-relaxed text-muted">
                Lighting, food, water and time of day add a little more from week to week. Check in under the same conditions to keep it small.
              </p>
            </div>
          </div>
        </section>
      </div>
    </article>
  )
}

function Change({ title, date, score, history, from }: { title: string; date?: string; score: Score; history: History; from: string }) {
  return (
    <div className="max-w-xl">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-1 mb-6 text-sm text-faint">{date ? mediumDate(date) : ''}</p>
      <ChangeGauge score={score} noiseThreshold={history.noiseThreshold} from={from} />
      <p className="mt-5 leading-relaxed text-muted">{score.explanation}</p>
    </div>
  )
}

/** Stays the same link at either end of the list, switched off, so it doesn't drop the focus. */
function Step({ to, disabled, label, icon: Icon }: { to: number; disabled: boolean; label: string; icon: typeof ChevronLeft }) {
  return (
    <Link
      to={`/check-ins/${to}`}
      viewTransition
      replace
      aria-label={label}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={(event) => disabled && event.preventDefault()}
      className={buttonClass('secondary', `px-3 ${disabled ? 'pointer-events-none opacity-35' : ''}`)}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
    </Link>
  )
}
