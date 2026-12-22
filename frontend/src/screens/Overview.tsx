import { useState } from 'react'
import { Link } from 'react-router'
import type { History, HistoryItem } from '../api/client'
import { useSession } from '../auth/sessionContext'
import { daysAgo, mediumDate, shortDate } from '../history/format'
import { checkInNumber } from '../history/report'
import { caption, verdict } from '../history/words'
import { PosterLink } from '../poster/PosterLink'
import { buttonClass, TEXT_LINK } from '../ui/buttonClass'
import { Button, Notice, Rule, Skeleton } from '../ui/kit'
import { LoadError } from './LoadError'

/** Posters on the wall before "Show all". */
const RECENT = 8

/** As wide as the page on phones; beside the words on large screens, as tall as the window allows. */
const HERO = 'w-full sm:max-w-md lg:w-[min(30rem,calc((100dvh-9rem)*0.75))] lg:max-w-none'
const HERO_GRID = 'grid gap-x-14 gap-y-6 pt-5 pb-14 sm:pt-8 lg:grid-cols-[auto_1fr] lg:items-end lg:pb-16'

/** The latest check-in as a poster, what it says, and the posters before it. */
export function Overview() {
  const { history, error } = useSession()
  const latest = history?.measurements.at(-1) ?? null

  return (
    <>
      <title>Overview | LiftLens</title>
      {error && !history ? (
        <div className="py-10">
          <LoadError wholePage message={error} />
        </div>
      ) : !history ? (
        <Loading />
      ) : latest ? (
        <>
          <Latest history={history} latest={latest} />
          {history.measurements.length > 1 && <Wall history={history} />}
        </>
      ) : (
        <FirstSteps />
      )}
    </>
  )
}

function Latest({ history, latest }: { history: History; latest: HistoryItem }) {
  const [now] = useState(() => new Date())
  const { headline, detail } = verdict(history, latest)
  const number = checkInNumber(history, latest)
  return (
    <section aria-label="Latest check-in" className={HERO_GRID}>
      <div className={HERO}>
        <PosterLink item={latest} number={number} labelled label={`Poster of your latest check-in: ${latest.shoulderToWaist.toFixed(2)}. Open the report`} />
      </div>
      <div className="max-w-xl">
        <h1 className="heading">{headline}</h1>
        <p className="mt-3 text-lg leading-relaxed">{detail}</p>
        {latest.score.status === 'flagged' && (
          <div className="mt-5">
            <Notice tone="flag">
              {/* The shoulder outline passed, so the server flagged the arm angle (ADR-013). */}
              {latest.shoulderCheck === 'ok'
                ? 'Next time, hold your arms the way you did in your baseline. The outline on the camera turns green when they match.'
                : 'Next time, hold your arms slightly away from your sides.'}
            </Notice>
          </div>
        )}
        <p className="mt-5 text-muted">
          Checked in {daysAgo(latest.timestamp, now)}.{' '}
          <Link to={`/check-ins/${number}`} viewTransition className={TEXT_LINK}>
            Open the report
          </Link>
        </p>
      </div>
    </section>
  )
}

function Wall({ history }: { history: History }) {
  const { profile } = useSession()
  const [all, setAll] = useState(false)
  const earlier = history.measurements.slice(0, -1).reverse()
  const shown = all ? earlier : earlier.slice(0, RECENT)
  return (
    <section>
      <Rule />
      <h2 className="pt-6 text-xl">{profile.name ? `${profile.name}'s` : 'Your'} earlier check-ins</h2>
      <ol reversed className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
        {shown.map((item) => {
          const says = caption(history, item)
          return (
            <li key={item.timestamp}>
              <PosterLink
                item={item}
                number={checkInNumber(history, item)}
                label={`${mediumDate(item.timestamp)}: ${item.shoulderToWaist.toFixed(2)}, ${says}`}
              />
              <p aria-hidden className="mt-2 leading-snug">
                <span className="font-semibold">{shortDate(item.timestamp)}</span>
                <span className="block text-muted">{says}</span>
              </p>
            </li>
          )
        })}
      </ol>
      {shown.length < earlier.length && (
        <Button type="button" variant="secondary" className="mt-8" onClick={() => setAll(true)}>
          Show all {earlier.length}
        </Button>
      )}
    </section>
  )
}

function FirstSteps() {
  const steps = [
    'Prop your phone upright at chest height, about 2\u00a0m away.',
    'Take three photos. You get ten seconds to step into place for each one.',
    'Their average is your baseline, and later check-ins are compared with it.',
  ]
  return (
    <section className={HERO_GRID}>
      {/* Large screens only: on a phone it would push the steps out of view. */}
      <div className={`${HERO} hidden lg:block`}>
        <div className="flex aspect-3/4 items-end border-2 border-dashed border-edge p-5 text-muted">Your first check-in goes here.</div>
      </div>
      <div className="max-w-xl">
        <h1 className="heading">Take your first check-in</h1>
        <ol className="mt-5 list-decimal space-y-2 pl-6 text-lg leading-relaxed marker:font-semibold">
          {steps.map((step) => (
            <li key={step} className="pl-1">
              {step}
            </li>
          ))}
        </ol>
        <Link to="/check-in" className={buttonClass('primary', 'mt-7')}>
          New check-in
        </Link>
        <p className="mt-4 text-sm text-muted">Photos are measured on this device and never uploaded.</p>
      </div>
    </section>
  )
}

function Loading() {
  return (
    <div role="status" className={HERO_GRID}>
      <span className="sr-only">Loading your latest check-in</span>
      <div className={HERO}>
        <Skeleton className="aspect-3/4 w-full" />
      </div>
      <div className="max-w-xl">
        <Skeleton className="h-11 w-4/5" />
        <Skeleton className="mt-4 h-24 w-full" />
      </div>
    </div>
  )
}
