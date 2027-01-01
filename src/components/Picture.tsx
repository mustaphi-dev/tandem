import * as Dialog from '@radix-ui/react-dialog'
import { Download, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { IconButton } from './ui/button'
import './picture.css'

/** A picture a model made: a small square in the chat, and the whole picture when it is opened. */
export function Picture({ src, name, children }: { src?: string; name: string; children?: ReactNode }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  if (!src || state === 'failed') return <p className="picture-gone">This picture can’t be loaded.</p>
  return (
    <figure className="picture-made">
      <Dialog.Root>
        <Dialog.Trigger
          className={state === 'ready' ? 'picture' : 'picture skeleton'}
          aria-label={'Open picture: ' + name}
        >
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setState('ready')}
            onError={() => setState('failed')}
          />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay picture-overlay" />
          <Dialog.Content className="picture-view" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Picture</Dialog.Title>
            <img src={src} alt={name} />
            <div>
              {/* The browser adds the ending that fits the file. */}
              <a
                className="iconbtn"
                href={src}
                download={name.replace(/\.+/g, ' ').slice(0, 60).trim()}
                title="Download"
                aria-label="Download"
              >
                <Download size={14} />
              </a>
              <Dialog.Close asChild>
                <IconButton label="Close">
                  <X size={14} />
                </IconButton>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {children && <figcaption className="picture-gone">{children}</figcaption>}
    </figure>
  )
}
/** A reply that has not started. */
export const TextWait = () => (
  <div className="text-wait" aria-hidden="true">
    <i className="skeleton" />
    <i className="skeleton" />
    <i className="skeleton" />
  </div>
)
