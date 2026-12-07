import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'
export type ButtonSize = 's' | 'm' | 'l'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent border-transparent text-white hover:bg-accent-ink',
  secondary: 'bg-white border-line text-ink hover:bg-soft',
  ghost: 'border-transparent text-ink-2 hover:bg-soft hover:text-ink',
  danger: 'bg-white border-danger/40 text-danger-ink hover:bg-danger-soft',
  link: 'border-transparent text-accent underline-offset-4 hover:underline !px-1',
}
const sizes: Record<ButtonSize, string> = { s: 'min-h-11 px-2.5', m: 'min-h-11 px-3', l: 'min-h-11 px-4 text-sm' }

export const buttonClass = (variant: ButtonVariant = 'secondary', size: ButtonSize = 'm', className = '') =>
  `inline-flex items-center justify-center gap-1.5 rounded-r border text-ui font-medium whitespace-normal text-center [overflow-wrap:anywhere] transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`

/** Shared action button. Every action in the studio uses this so primary, secondary and destructive actions look consistent. */
export function Button({ variant = 'secondary', size = 'm', icon, className = '', children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode }) {
  return <button type="button" {...p} className={buttonClass(variant, size, className)}>{icon}{children}</button>
}

/** Icon-only button: the label is required so screen readers announce the action. */
export function IconBtn({ label, children, className = '', variant = 'ghost', ...p }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & { label: string; variant?: ButtonVariant }) {
  return <button type="button" aria-label={label} title={label} {...p} className={`${buttonClass(variant, 'm', className)} min-w-11 !px-0`}>{children}</button>
}
