import * as Primitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from './button'
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Primitive.Root
      open
      onOpenChange={(value) => {
        if (!value) close()
      }}
    >
      <Primitive.Portal>
        <Primitive.Overlay className="overlay" />
        <Primitive.Content className={'dialog' + (wide ? ' wide' : '')} aria-describedby={undefined}>
          <div className="modal-head">
            <Primitive.Title>{title}</Primitive.Title>
            <Primitive.Close asChild>
              <IconButton label="Close">
                <X size={19} />
              </IconButton>
            </Primitive.Close>
          </div>
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
