import { useEffect, useState, type ReactNode } from 'react'
import { BodyFigure } from '../figure/BodyFigure'
import { changeFor, MAX_RATIO, MIN_RATIO } from '../figure/bodyModel'
import { ScanFigure } from '../figure/ScanFigure'
import { Wordmark } from '../ui/kit'
import { motionEnabled } from '../ui/motion'
import { useFocusOnArrival } from '../ui/useFocusOnArrival'

// What LiftLens does, for people who haven't signed in yet. Each line must stay
// true to the app: see docs/scoring.md and ADR-002 (photo never leaves the device).
const POINTS = [
  { title: 'Measured, not guessed', text: 'Three front photos become one number: how wide your shoulders are next to your waist.' },
  { title: 'Compared only with you', text: 'Your first check-in is the baseline. Small wobbles are called noise, not progress.' },
  { title: 'Private by design', text: 'Photos are measured on your device and never uploaded. Only the numbers are saved.' },
]

// Ratios of the figure itself, so the number is always the one that's drawn.
const EXAMPLES = [2, 2.24, 1.8, 2.12]
const MIN = +MIN_RATIO.toFixed(2)
const MAX = +MAX_RATIO.toFixed(2)

/** The example body, or the one drawn from lines where the pictures or WebGL aren't available. */
function ExampleBody({ ratio, growMs }: { ratio: number; growMs?: number }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return <ScanFigure ratio={ratio} labels label={`An example body with shoulders ${ratio.toFixed(2)} times as wide as the waist`} />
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
  const [ratio, setRatio] = useState(EXAMPLES[0])
  const [touched, setTouched] = useState(false)

  // Moves through a few examples until someone takes over.
  useEffect(() => {
    if (touched || !motionEnabled()) return
    let i = 0
    const timer = setInterval(() => {
      i = (i + 1) % EXAMPLES.length
      setRatio(EXAMPLES[i])
    }, 3200)
    return () => clearInterval(timer)
  }, [touched])

  return (
    <>
      {/* On phones he's cut at the thighs, so the shoulders have the room. Turning him stops the examples too. */}
      <div
        onPointerDown={() => setTouched(true)}
        onKeyDown={() => setTouched(true)}
        className="-mx-5 flex h-[24rem] justify-center overflow-hidden mask-b-from-80% sm:mx-0 lg:h-full lg:min-h-0 lg:flex-1 lg:items-center lg:overflow-visible lg:mask-none"
      >
        <ExampleBody ratio={ratio} growMs={touched ? 90 : 420} />
      </div>
      <label className="mx-auto mt-4 flex w-full max-w-sm items-center gap-4 text-sm text-muted">
        <span className="shrink-0">Try a ratio</span>
        <input
          type="range"
          min={MIN}
          max={MAX}
          step={0.01}
          value={ratio}
          onChange={(e) => {
            setTouched(true)
            setRatio(Number(e.target.value))
          }}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-accent"
        />
        <output className="numeral w-10 text-right text-base font-semibold tracking-normal text-ink">{ratio.toFixed(2)}</output>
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
        {intro && <p className="mt-10 text-3xl leading-tight font-semibold tracking-tight text-balance lg:hidden">Track your shape, not just your weight.</p>}
        <div className="mt-8 w-full max-w-md lg:mt-0">
          <h1 className="text-2xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-muted">{subtitle}</p>}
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
              <p className="hidden text-4xl leading-[1.05] font-semibold tracking-[-0.035em] text-balance lg:block xl:text-5xl xl:[@media(min-height:50rem)]:text-6xl">
                Track your shape, not just your weight.
              </p>
              <dl className="space-y-5 lg:mt-10">
                {POINTS.map(({ title: point, text }) => (
                  <div key={point} className="max-w-sm">
                    <dt className="font-semibold">{point}</dt>
                    <dd className="mt-0.5 leading-relaxed text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="flex min-h-0 flex-col">
              <TryIt />
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-h-0 flex-1 items-center justify-center py-6">
              <ExampleBody ratio={EXAMPLES[0]} />
            </div>
            <FigureCredit />
          </>
        )}
      </section>
    </main>
  )
}
