import { useEffect, useRef } from 'react'
import { ArrowUp, Square, X } from 'lucide-react'
import { IconButton } from './ui/button'

const GAP = 6
/** Takes over the message box while someone speaks. */
export function Recorder({
  level,
  stopping,
  loading,
  discard,
  stop,
  send,
}: {
  level: () => number
  stopping: boolean
  loading: number
  discard: () => void
  stop: () => void
  send: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const finish = useRef<HTMLButtonElement>(null)
  const latest = useRef({ level, discard })
  latest.current = { level, discard }
  useEffect(() => {
    finish.current?.focus()
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      latest.current.discard()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  // One dot per step, newest on the right. Louder sound makes a taller bar.
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const levels: number[] = []
    const draw = () => {
      const scale = window.devicePixelRatio || 1,
        { clientWidth: width, clientHeight: height } = el
      el.width = width * scale
      el.height = height * scale
      ctx.scale(scale, scale)
      ctx.fillStyle = getComputedStyle(el).color
      levels.push(latest.current.level())
      levels.splice(0, levels.length - Math.ceil(width / GAP))
      for (let i = 0; i * GAP < width; i++) {
        const tall = 2 + (levels[levels.length - 1 - i] || 0) * (height - 2)
        ctx.beginPath()
        ctx.roundRect(width - (i + 1) * GAP, (height - tall) / 2, 2, tall, 1)
        ctx.fill()
      }
    }
    draw()
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setInterval(draw, still ? 500 : 70)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="recorder" data-stopping={stopping || undefined}>
      <IconButton label="Discard recording" onClick={discard}>
        <X size={16} />
      </IconButton>
      <canvas ref={canvas} aria-hidden />
      <span role="status" className="sr-only">
        {stopping ? 'Finishing' : 'Recording'}
        {loading > 0 && '. Getting your language ready, once'}
      </span>
      {loading > 0 && (
        <small aria-hidden title="Tandem downloads your language once. You can keep talking.">
          Getting your language ready, {Math.round(loading * 100)}%
        </small>
      )}
      <IconButton label="Stop and edit" disabled={stopping} onClick={stop}>
        <Square size={12} fill="currentColor" />
      </IconButton>
      <IconButton ref={finish} className="send" label="Send message" onClick={send}>
        <ArrowUp size={21} />
      </IconButton>
    </div>
  )
}
