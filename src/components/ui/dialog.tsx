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
  description,
  role = 'dialog',
}: {
  title: string
  close: () => void
  children: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  wide?: boolean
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
          className={'dialog' + (wide ? ' wide' : '')}
          role={role}
          aria-describedby={undefined}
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
          <div className="modal-head">
            <Primitive.Title>{title}</Primitive.Title>
            <Primitive.Close asChild>
              <IconButton label="Close">
                <X size={19} />
              </IconButton>
            </Primitive.Close>
          </div>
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
