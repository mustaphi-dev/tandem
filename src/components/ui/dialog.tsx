import * as Primitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, type ReactNode, type RefObject } from 'react'
import { IconButton } from './button'
export function Dialog({
  title,
  close,
  children,
  initialFocus,
  wide = false,
  palette = false,
  description,
  role = 'dialog',
}: {
  title: string
  close: () => void
  children: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  wide?: boolean
  // The content supplies its own header, so the title is only read out.
  palette?: boolean
  // Read with the title when the dialog opens.
  description?: ReactNode
  role?: 'dialog' | 'alertdialog'
}) {
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Primitive.Root
      open
      onOpenChange={(value) => {
        if (!value) close()
      }}
    >
      <Primitive.Portal>
        <Primitive.Overlay className="overlay" />
        <Primitive.Content
          className={'dialog' + (wide ? ' wide' : '') + (palette ? ' palette' : '')}
          role={role}
          aria-describedby={undefined}
          onEscapeKeyDown={(event) => {
            // A preview that is open in the dialog closes first.
            const inner = document.querySelector<HTMLElement>('.dialog :popover-open')
            if (!inner) return
            event.preventDefault()
            inner.hidePopover()
          }}
          onOpenAutoFocus={(event) => {
            if (!initialFocus?.current) return
            event.preventDefault()
            if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement
            initialFocus.current.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) => {
            if (!opener.current?.isConnected || document.activeElement !== document.body) return
            event.preventDefault()
            opener.current.focus({ preventScroll: true })
          }}
        >
          {palette ? (
            <Primitive.Title className="sr-only">{title}</Primitive.Title>
          ) : (
            <div className="modal-head">
              <Primitive.Title>{title}</Primitive.Title>
              <Primitive.Close asChild>
                <IconButton label="Close">
                  <X size={18} />
                </IconButton>
              </Primitive.Close>
            </div>
          )}
          {description && (
            <div className="modal-body">
              <Primitive.Description>{description}</Primitive.Description>
            </div>
          )}
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
