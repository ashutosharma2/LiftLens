// Button looks, shared by <Button> and links that act as buttons.
export type ButtonVariant = 'primary' | 'secondary' | 'quiet'

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-[0.9375rem] font-semibold transition-[background-color,border-color,color,transform] duration-200 ease-measure active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100'

const LOOK: Record<ButtonVariant, string> = {
  primary: 'sweep bg-accent text-ground hover:bg-[#5fe3b1] disabled:bg-raised disabled:text-faint',
  secondary: 'border border-line bg-surface text-ink hover:border-deep hover:bg-raised disabled:text-faint',
  quiet: 'text-muted hover:bg-raised hover:text-ink',
}

export function buttonClass(variant: ButtonVariant = 'primary', className = ''): string {
  return `${BASE} ${LOOK[variant]} ${className}`
}
