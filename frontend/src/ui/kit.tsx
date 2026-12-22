// Small shared UI pieces in the LiftLens look.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { buttonClass, type ButtonVariant } from './buttonClass'

export function Wordmark() {
  return <span className="text-lg font-extrabold tracking-tight [font-stretch:118%]">LiftLens</span>
}

/** A line between the parts of a page. */
export function Rule() {
  return <div aria-hidden className="h-0.5 bg-ink" />
}

export function Field({ label, hint, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input
        {...input}
        className="mt-1.5 min-h-12 w-full border border-edge bg-paper px-3.5 text-base text-ink hover:border-ink disabled:border-line disabled:bg-transparent disabled:text-faint"
      />
      {hint && <span className="mt-1.5 block text-sm leading-snug text-faint">{hint}</span>}
    </label>
  )
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button {...props} className={buttonClass(variant, className)} />
}

export function Notice({ tone, children }: { tone: 'error' | 'info' | 'flag'; children: ReactNode }) {
  const look = {
    error: 'bg-error text-paper',
    info: 'bg-paper text-ink',
    flag: 'bg-yellow text-ink',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`px-4 py-3 leading-relaxed ${look}`}>
      {children}
    </div>
  )
}

/** A placeholder the size of what's loading. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-loading bg-paper ${className}`} />
}
