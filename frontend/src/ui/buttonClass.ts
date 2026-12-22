// Button looks, shared by <Button> and links that act as buttons.
export type ButtonVariant = 'primary' | 'secondary' | 'quiet'

const BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base font-semibold transition-colors disabled:cursor-not-allowed'

const LOOK: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-paper hover:bg-[#33373a] disabled:bg-line disabled:text-muted',
  secondary: 'border-2 border-ink text-ink hover:bg-paper disabled:border-line disabled:text-faint',
  quiet: 'text-ink underline decoration-edge underline-offset-4 hover:decoration-ink disabled:text-faint',
}

export function buttonClass(variant: ButtonVariant = 'primary', className = ''): string {
  return `${BASE} ${LOOK[variant]} ${className}`
}

/** A link inside or beside text. */
export const TEXT_LINK = 'font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink'
