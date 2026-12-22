import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import type { History, HistoryItem, Score } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { BodyMap } from '../history/BodyMap'
import { longDate, mediumDate, noiseLabel } from '../history/format'
import { baselineOf, checkInAt, checkInNumber, inputRows, previousScored } from '../history/report'
import { verdict } from '../history/words'
import { posterInput } from '../poster/design'
import { Poster } from '../poster/Poster'
import { ChangeGauge } from '../score/ChangeGauge'
import { buttonClass } from '../ui/buttonClass'
import { Notice, Rule, Skeleton } from '../ui/kit'
import { LoadError } from './LoadError'

/** The poster on the left, staying in view, and everything about it on the right. */
const PAGE = 'grid gap-x-14 gap-y-8 pt-5 sm:pt-8 lg:grid-cols-[min(24rem,calc((100dvh-9rem)*0.75))_1fr] lg:items-start'

/** One check-in in full: the score, what it's compared with, and how it was worked out. */
export function Report() {
  const { number } = useParams()
  const { history, error } = useSession()

  if (error && !history) {
    return (
      <div className="py-10">
        <LoadError wholePage message={error} />
      </div>
    )
  }
  if (!history) {
    return (
      <div role="status" className={PAGE}>
        <span className="sr-only">Loading this check-in</span>
        <Skeleton className="aspect-3/4 w-full max-w-md" />
        <div>
          <Skeleton className="h-11 w-3/4" />
          <Skeleton className="mt-4 h-40 w-full" />
        </div>
      </div>
    )
  }

  const item = checkInAt(history, number)
  if (!item) {
    return (
      <div className="max-w-lg py-10">
        <h1 className="heading">There's no check-in {number}</h1>
        <p className="mt-3">You have {history.measurements.length} so far.</p>
        <Link to="/progress" className={buttonClass('secondary', 'mt-6')}>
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
  const { headline, detail } = verdict(history, item)
  const poster = posterInput(item, number)

  return (
    <article className={PAGE}>
      <title>{`Check-in ${number} | LiftLens`}</title>

      <div className="max-w-md lg:sticky lg:top-20">
        <div style={{ viewTransitionName: 'poster' }}>
          <Poster {...poster} labelled label={`Poster of check-in ${number}: ${item.shoulderToWaist.toFixed(2)}`} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The strips are drawn to scale: the top one is {item.shoulderToWaist.toFixed(2)} times as long as the bottom one.
          {(status === 'increased' || status === 'decreased') &&
            ` Its ${status === 'increased' ? 'marked' : 'dashed'} ends are the difference from your baseline.`}
        </p>
      </div>

      <div className="min-w-0">
        {justSaved && (
          <div className="mb-6 max-w-xl">
            <Notice tone={flagged ? 'flag' : 'info'}>{flagged ? "Saved, but it won't count towards progress." : 'Saved.'}</Notice>
          </div>
        )}
        <div className="flex items-start justify-between gap-6">
          <p className="pt-2 text-muted">
            Check-in {number}, {longDate(item.timestamp)}
          </p>
          <nav aria-label="Other check-ins" className="flex gap-2">
            <Step to={number - 1} disabled={number === 1} label="Earlier check-in" icon={ChevronLeft} />
            <Step to={number + 1} disabled={number === total} label="Later check-in" icon={ChevronRight} />
          </nav>
        </div>
        <h1 className="heading mt-3 max-w-2xl">{headline}</h1>
        <p className="mt-3 max-w-xl text-lg leading-relaxed">{detail}</p>
        {earlierMethod && (
          <p className="mt-3 max-w-xl leading-relaxed text-muted">
            It was measured with an earlier method, so it isn't compared with newer check-ins.
          </p>
        )}

        {!flagged && status !== 'baseline' && (
          <div className="mt-12 grid gap-12 xl:grid-cols-2">
            <Change title="Since your baseline" date={baseline?.timestamp} score={item.score} history={history} from="your baseline" />
            {item.sinceLast && (
              <Change
                title="Since the check-in before"
                date={previous?.timestamp}
                score={item.sinceLast}
                history={history}
                from="your previous check-in"
              />
            )}
          </div>
        )}

        <section className="mt-14">
          <Rule />
          <h2 className="pt-6 text-xl">What was measured</h2>
          <p className="mt-2 max-w-xl leading-relaxed">Two widths, averaged over three front photos. Nothing else is scored.</p>
          <div className="mt-8">
            <BodyMap ratio={item.shoulderToWaist} score={item.score} />
          </div>
        </section>

        <section className="mt-14">
          <Rule />
          <h2 className="pt-6 text-xl">The sum</h2>
          <p className="mt-2 max-w-xl leading-relaxed">{item.score.formula}</p>
          <dl className="mt-3 max-w-xl divide-y divide-line">
            {inputRows(item.score).map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-6 py-2.5">
                <dt>{label}</dt>
                <dd className="numeral font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-14">
          <Rule />
          <h2 className="pt-6 text-xl">How sure is it?</h2>
          <p className="mt-2 max-w-xl leading-relaxed">
            Photos of an unchanged body still vary with stance, distance and light. In repeat check-ins that came to about{' '}
            {noiseLabel(history.noiseThreshold)}, so a smaller change is reported as no clear change. Food, water and time of day add a little
            more from week to week, so check in under the same conditions each time.
          </p>
        </section>
      </div>
    </article>
  )
}

function Change({ title, date, score, history, from }: { title: string; date?: string; score: Score; history: History; from: string }) {
  return (
    <div className="max-w-xl">
      <h2 className="text-xl">{title}</h2>
      <p className="mt-1 mb-5 text-muted">{date ? mediumDate(date) : ''}</p>
      <ChangeGauge score={score} noiseThreshold={history.noiseThreshold} from={from} />
      <p className="mt-5 leading-relaxed">{score.explanation}</p>
    </div>
  )
}

/** Stays the same link at either end of the list, switched off, so it doesn't drop the focus. */
function Step({ to, disabled, label, icon: Icon }: { to: number; disabled: boolean; label: string; icon: typeof ChevronLeft }) {
  return (
    <Link
      to={`/check-ins/${to}`}
      replace
      aria-label={label}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={(event) => disabled && event.preventDefault()}
      className={buttonClass('secondary', `px-3 ${disabled ? 'pointer-events-none opacity-30' : ''}`)}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
    </Link>
  )
}
