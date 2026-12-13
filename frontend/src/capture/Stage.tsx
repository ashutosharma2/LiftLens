// Picture frames shared by the check-in screens: the live camera, the review
// and the measuring step. The photo is shown in place and never copied anywhere.
import { useEffect, useRef, type ReactNode } from 'react'
import { STEP_FOCUS } from './stepFocus'

/**
 * Frame shaped exactly like the picture (width / height), so anything drawn
 * over it lines up with the photo. It's as tall as the screen allows after the
 * header, a line of text and the buttons. `withResult` leaves more room on
 * phones, where a result and its buttons go under the picture.
 */
export function Stage({ aspect, withResult = false, children }: { aspect: number; withResult?: boolean; children: ReactNode }) {
  return (
    <div
      className={`relative mx-auto overflow-hidden rounded-xl bg-black ring-1 ring-line lg:[--room:13rem] ${withResult ? '[--room:24.5rem]' : '[--room:13rem]'}`}
      style={{ aspectRatio: aspect, width: `min(100%, calc((100dvh - var(--room)) * ${aspect}))` }}
    >
      {children}
    </div>
  )
}

export function Overlay({ children }: { children: ReactNode }) {
  return <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-ink">{children}</div>
}

/** Shows the in-memory photo canvas without copying it anywhere. */
export function PhotoView({ photo }: { photo: HTMLCanvasElement }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.replaceChildren(photo)
  }, [photo])
  return <div ref={ref} className="h-full w-full [&>canvas]:h-full [&>canvas]:w-full [&>canvas]:object-cover" />
}

/**
 * One check-in screen: the picture, with its controls beside it on wide screens
 * and under it on phones. `label` names the step for screen readers.
 */
export function StageLayout({ picture, label, children }: { picture: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-5 pt-5 lg:grid-cols-[1fr_22rem] lg:items-center lg:gap-14 lg:pt-8">
      <div className="min-w-0">{picture}</div>
      <div {...STEP_FOCUS} role="group" aria-label={label} className="min-w-0 outline-none focus-visible:outline-none">
        {children}
      </div>
    </div>
  )
}
