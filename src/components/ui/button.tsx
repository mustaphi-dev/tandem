import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
const variants = cva('', {
  variants: { variant: { default: 'primary', outline: 'bordered', ghost: 'basic', icon: 'iconbtn muted' } },
  defaultVariants: { variant: 'default' },
})
export function Button({
  variant,
  className,
  asChild,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Element = asChild ? Slot : 'button'
  return <Element data-slot="button" className={variants({ variant, className })} {...props} />
}
export function IconButton({ label, ...props }: ComponentProps<'button'> & { label: string }) {
  return <Button type="button" variant="icon" title={label} aria-label={label} {...props} />
}
