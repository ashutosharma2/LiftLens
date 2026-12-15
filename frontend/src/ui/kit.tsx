// Small shared UI pieces in the LiftLens look.
import { CircleAlert, CircleCheck } from 'lucide-react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { buttonClass, type ButtonVariant } from './buttonClass'

/** Four scan lines, wide at the shoulders and narrow at the waist. They ripple when pointed at. */
export function Mark({ className = 'size-5' }: { className?: string }) {
  const rows = [22, 18, 14, 11]
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className}>
      {rows.map((width, i) => (
        <rect
          key={width}
          x={12 - width / 2}
          y={3.5 + i * 5}
          width={width}
          height="2.4"
          rx="1.2"
          style={{ transitionDelay: `${i * 45}ms` }}
          className={`origin-center transition-transform duration-300 ease-settle [transform-box:fill-box] group-hover:scale-x-[0.72] ${
            i === 0 || i === 3 ? 'fill-accent' : 'fill-deep'
          }`}
        />
      ))}
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="group inline-flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
      <Mark />
      LiftLens
    </span>
  )
}

/** A panel framed by four corner brackets, like a camera viewfinder. The brackets close in when `active`. */
export function Viewfinder({ children, active = false, className = '' }: { children: ReactNode; active?: boolean; className?: string }) {
  const corner = `pointer-events-none absolute size-6 transition-all duration-300 ease-settle ${active ? 'border-accent' : 'border-deep'}`
  const inset = active ? 'm-3' : 'm-0'
  return (
    <div className={`relative ${className}`}>
      <span aria-hidden className={`${corner} ${inset} left-0 top-0 rounded-tl-md border-l-2 border-t-2`} />
      <span aria-hidden className={`${corner} ${inset} right-0 top-0 rounded-tr-md border-r-2 border-t-2`} />
      <span aria-hidden className={`${corner} ${inset} bottom-0 left-0 rounded-bl-md border-b-2 border-l-2`} />
      <span aria-hidden className={`${corner} ${inset} bottom-0 right-0 rounded-br-md border-b-2 border-r-2`} />
      {children}
    </div>
  )
}

/** A hairline that draws itself from the left. */
export function Rule({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`h-px origin-left animate-draw-x bg-line ${className}`} />
}

export function Field({ label, hint, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="group/field block">
      <span className="text-sm font-medium text-muted transition-colors group-focus-within/field:text-ink">{label}</span>
      <span className="relative mt-1.5 block overflow-hidden rounded-[10px]">
        <input
          {...input}
          className="min-h-11 w-full rounded-[10px] border border-line bg-surface px-3.5 text-base text-ink transition-colors placeholder:text-faint hover:border-deep focus:border-deep focus:outline-none disabled:text-faint"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-center scale-x-0 bg-accent transition-transform duration-300 ease-measure group-focus-within/field:scale-x-100"
        />
      </span>
      {hint && <span className="mt-1.5 block text-[0.8125rem] leading-snug text-faint">{hint}</span>}
    </label>
  )
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button {...props} className={buttonClass(variant, className)} />
}

export function Notice({ tone, children }: { tone: 'error' | 'info' | 'flag'; children: ReactNode }) {
  const look = {
    error: 'bg-error/10 text-error',
    info: 'bg-accent/10 text-accent',
    flag: 'bg-flag/10 text-flag',
  }[tone]
  const Icon = tone === 'info' ? CircleCheck : CircleAlert
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex animate-appear gap-2.5 rounded-[10px] px-3.5 py-3 text-sm leading-relaxed ${look}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
      <div className="text-ink">{children}</div>
    </div>
  )
}

/** A placeholder the size of what's loading. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-loading rounded-md bg-raised ${className}`} />
}
