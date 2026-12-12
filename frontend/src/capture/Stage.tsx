// Picture frames shared by the check-in screens: the live camera, the review
// and the measuring step. The photo is shown in place and never copied anywhere.
import { useEffect, useRef, type ReactNode } from 'react'

/** Nearly full height on a phone, leaving room for the header, one line of text and the buttons. */
export const FULL_HEIGHT = 'calc(100dvh - 13rem)'

/**
 * Frame shaped exactly like the picture (width / height), so anything drawn
 * over it lines up with the photo.
 */
export function Stage({ aspect, children }: { aspect: number; children: ReactNode }) {
  return (
    <div
      className="relative mx-auto overflow-hidden rounded-xl bg-black ring-1 ring-line"
      style={{ aspectRatio: aspect, width: `min(100%, calc(${FULL_HEIGHT} * ${aspect}))` }}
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
 * and under it on phones.
 */
export function StageLayout({ picture, children }: { picture: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-5 pt-5 lg:grid-cols-[1fr_22rem] lg:items-center lg:gap-14 lg:pt-8">
      <div className="min-w-0">{picture}</div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
