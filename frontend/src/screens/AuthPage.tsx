import { useState, type ReactNode } from 'react'
import { BodyFigure } from '../figure/BodyFigure'
import { changeFor, MAX_RATIO, MIN_RATIO } from '../figure/bodyModel'
import { Poster } from '../poster/Poster'
import { Wordmark } from '../ui/kit'
import { useFocusOnArrival } from '../ui/useFocusOnArrival'

// What LiftLens does, for people who haven't signed in yet. Each line must stay
// true to the app: see docs/scoring.md and ADR-002 (photo never leaves the device).
const WHAT = 'How wide are your shoulders next to your waist?'
const FACTS = [
  'You take three front photos. LiftLens finds your outline and divides the width of your shoulders by the width of your waist.',
  'Your first check-in is your baseline. A later one counts as a change only when it differs by more than repeat photos of the same body do.',
  'The photos are measured on your device and never uploaded. Only the numbers are saved.',
]

// The figure's own ratios, so the number is always the one that's drawn.
const EXAMPLE = 2
const MIN = +MIN_RATIO.toFixed(2)
const MAX = +MAX_RATIO.toFixed(2)

/** The example body, or the same ratio as a poster where the pictures or WebGL aren't available. */
function ExampleBody({ ratio, growMs }: { ratio: number; growMs?: number }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <Poster
        ratio={ratio}
        status="baseline"
        number={1}
        labelled
        label={`An example: shoulders ${ratio.toFixed(2)} times as wide as the waist`}
        className="max-w-80 self-center"
      />
    )
  }
  return (
    <BodyFigure
      change={changeFor(ratio)}
      growMs={growMs}
      lazyTurn
      className="h-[34rem] shrink-0 max-[22.5rem]:-translate-x-5 lg:h-full lg:max-h-[40rem]"
      onFail={() => setFailed(true)}
    />
  )
}

/** A body anyone can reshape: the side delts grow with the ratio, which is the quickest way to see what the score means. */
function TryIt() {
  const [ratio, setRatio] = useState(EXAMPLE)
  return (
    <>
      {/* On phones he's cut at the thighs, so the shoulders have the room. */}
      <div className="-mx-5 flex h-[24rem] justify-center overflow-hidden sm:mx-0 lg:h-full lg:min-h-0 lg:flex-1 lg:items-center lg:overflow-visible">
        <ExampleBody ratio={ratio} growMs={90} />
      </div>
      <label className="mx-auto mt-4 flex w-full max-w-sm items-center gap-4">
        <span className="shrink-0 text-sm font-semibold">Try a ratio</span>
        <input
          type="range"
          min={MIN}
          max={MAX}
          step={0.01}
          value={ratio}
          onChange={(e) => setRatio(Number(e.target.value))}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-ink"
        />
        <output className="numeral w-12 text-right text-lg font-bold">{ratio.toFixed(2)}</output>
      </label>
      <FigureCredit />
    </>
  )
}

/** The figure's licence asks for this wherever it's shown; Settings has the full version. */
function FigureCredit() {
  return (
    <p className="mx-auto mt-2 max-w-sm text-center text-xs leading-relaxed text-faint">
      Figure adapted from{' '}
      <a href="https://github.com/robin38n/human-muscle-rig" className="underline underline-offset-2 hover:text-ink">
        human-muscle-rig
      </a>{' '}
      © 2026 Robin Neubauer and{' '}
      <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" className="underline underline-offset-2 hover:text-ink">
        BodyParts3D
      </a>{' '}
      © DBCLS,{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/" className="underline underline-offset-2 hover:text-ink">
        CC BY 4.0
      </a>
    </p>
  )
}

/**
 * The signed-out pages: the form on one side, and on the other what LiftLens
 * does (`intro`) or just the figure. On phones the form comes first.
 */
export function AuthPage({ title, subtitle, intro = false, children }: { title: string; subtitle?: string; intro?: boolean; children: ReactNode }) {
  const ref = useFocusOnArrival<HTMLElement>()
  return (
    <main
      ref={ref}
      tabIndex={-1}
      className="mx-auto grid min-h-dvh w-full max-w-7xl px-5 sm:px-8 outline-none focus-visible:outline-none lg:grid-cols-[1fr_22rem] lg:gap-12 xl:grid-cols-[1fr_26rem] xl:gap-20"
    >
      <title>{`${title} | LiftLens`}</title>
      <div className="flex flex-col py-6 lg:order-2 lg:justify-center lg:py-10">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        {intro && <p className="mt-6 text-2xl leading-tight font-extrabold tracking-tight text-balance [font-stretch:118%] lg:hidden">{WHAT}</p>}
        <div className="mt-8 w-full max-w-md lg:mt-0">
          <h1 className="text-2xl">{title}</h1>
          {subtitle && <p className="mt-1.5">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </div>

      <section aria-label="What LiftLens does" className={`pb-12 lg:h-dvh lg:py-8 ${intro ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'}`}>
        <div className="hidden lg:block">
          <Wordmark />
        </div>
        {intro ? (
          <div className="grid flex-1 gap-10 lg:min-h-0 lg:grid-cols-[1fr_1.05fr] lg:gap-6">
            <div className="order-2 lg:order-none lg:self-center">
              <p className="hidden text-4xl leading-[1.08] font-extrabold tracking-tight text-balance [font-stretch:118%] lg:block">{WHAT}</p>
              <ul className="max-w-md space-y-4 leading-relaxed lg:mt-8">
                {FACTS.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
            <div className="flex min-h-0 flex-col">
              <TryIt />
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center py-6">
              <ExampleBody ratio={EXAMPLE} />
            </div>
            <FigureCredit />
          </>
        )}
      </section>
    </main>
  )
}
