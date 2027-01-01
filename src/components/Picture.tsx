import { useState, type CSSProperties, type ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Dialog } from './ui/dialog'
import './picture.css'

const sized = (wide: number | string, high: number | string) =>
  ({ '--wide': wide, '--high': high }) as CSSProperties
type Props = { src?: string; name: string; width?: number; height?: number; children?: ReactNode }
/** A picture a model made. Its place is kept in the right shape until it has loaded. */
export function Picture({ src, name, width = 1, height = 1, children }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [open, setOpen] = useState(false)
  // The browser adds the ending that fits the file.
  const save = (
    <a
      className="iconbtn"
      href={src}
      download={name.replace(/\.+/g, ' ').slice(0, 60).trim()}
      title="Download"
      aria-label="Download picture"
    >
      <Download size={16} />
    </a>
  )
  if (!src || state === 'failed') return <p className="picture-gone">This picture can’t be loaded.</p>
  return (
    <figure className="picture" style={sized(width, height)}>
      <button
        type="button"
        className={state === 'ready' ? 'picture-open' : 'picture-open skeleton'}
        aria-label={'Enlarge picture: ' + name}
        onClick={() => setOpen(true)}
      >
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
        />
      </button>
      {save}
      {children && <figcaption>{children}</figcaption>}
      {open && (
        <Dialog title="Picture" wide close={() => setOpen(false)}>
          <div className="picture-full">
            <img src={src} alt={name} />
            {save}
          </div>
        </Dialog>
      )}
    </figure>
  )
}
/** Where a picture will be, while a model makes it. */
export function PictureWait({ shape, stop }: { shape: string; stop: () => void }) {
  const [wide, high] = shape.split(':')
  return (
    <>
      <div className="picture" style={sized(wide, high)}>
        <div className="picture-open skeleton" />
      </div>
      <p className="picture-status">
        <span role="status">Drawing…</span>
        <button type="button" onClick={stop}>
          Stop
        </button>
      </p>
    </>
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
