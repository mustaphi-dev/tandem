import { useEffect, useRef } from 'react'
import { useMotion } from './motion.ts'

type Point = { x: number; y: number }
const smooth = (t: number) => t * t * (3 - 2 * t)
function route(a: Point, b: Point, width: number, loop: boolean) {
  const h = b.y - a.y
  // Phones have no room beside the words, so the line keeps to the right-hand margin.
  if (width <= 760) {
    const x = width - 11
    const bend = Math.min(56, h / 2)
    return (
      `M${a.x} ${a.y}C${a.x} ${a.y + bend * 0.7} ${x} ${a.y + bend * 0.3} ${x} ${a.y + bend}` +
      `L${x} ${b.y - bend}C${x} ${b.y - bend * 0.3} ${b.x} ${b.y - bend * 0.7} ${b.x} ${b.y}`
    )
  }
  // An S from one to the other. The two stretches beside open space tie one loop on the way, like the thread in the hero.
  const r = loop && h > 260 ? Math.min(40, h / 9) : 0
  const side = b.x < a.x ? -1 : 1
  // The loop starts and ends in the direction the line is already going there.
  const lean = Math.atan2((b.x - a.x) * 1.485, h)
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)]
  return Array.from({ length: 121 }, (_, i) => {
    const t = i / 120
    // While it ties the loop, the line hardly moves on.
    const turn = Math.min(1, Math.max(0, (t - 0.3) / 0.4)) * Math.PI * 2
    const on = r * Math.sin(turn)
    const aside = side * r * (1 - Math.cos(turn))
    const u = !r ? t : t < 0.3 ? t * 1.5 : t < 0.7 ? 0.45 + (t - 0.3) * 0.25 : 0.55 + (t - 0.7) * 1.5
    const x = a.x + (b.x - a.x) * smooth(u) + on * sin + aside * cos
    const y = a.y + h * u + on * cos - aside * sin
    return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
  }).join('')
}

/**
 * The chat, running down the page. Sections mark where the line leaves and arrives with
 * data-thread-out (bottom edge), data-thread-in and data-thread-end (top edge). The value is how far
 * across the element, 0 to 1. Scrolling carries the message along.
 */
export function PageThread() {
  const ref = useRef<SVGSVGElement>(null)
  const motion = useMotion()
  useEffect(() => {
    const svg = ref.current!
    const page = svg.parentElement!
    const dot = svg.querySelector('circle')!
    const paths = Array.from(svg.querySelectorAll('path'))
    let frame = 0
    function draw() {
      frame = 0
      const origin = page.getBoundingClientRect()
      const ends = Array.from(
        page.querySelectorAll<HTMLElement>('[data-thread-out],[data-thread-in],[data-thread-end]'),
      )
      const at = (node: HTMLElement) => {
        const { threadOut, threadIn, threadEnd } = node.dataset
        const box = node.getBoundingClientRect()
        return {
          out: threadOut !== undefined,
          x: box.left - origin.left + box.width * (Number(threadOut || threadIn || threadEnd) || 0.5),
          y: (threadOut === undefined ? box.top : box.bottom) - origin.top,
        }
      }
      const points = ends.map(at)
      const pairs = points.flatMap((a, i) => {
        const b = points[i + 1]
        return a.out && b && !b.out && b.y > a.y ? [[a, b]] : []
      })
      // The message rides a little below the middle of the window, and catches up over the last screen.
      const left = Math.max(0, origin.bottom - innerHeight)
      const reach = innerHeight * (1 - 0.38 * Math.min(1, left / innerHeight)) - origin.top
      dot.style.opacity = '0'
      paths.forEach((path, i) => {
        const pair = pairs[i]
        path.style.display = pair ? '' : 'none'
        if (!pair) return
        const [a, b] = pair
        const h = b.y - a.y
        const d = route(a, b, page.clientWidth, i === 0 || i === 2)
        if (path.getAttribute('d') !== d) path.setAttribute('d', d)
        const done = motion ? Math.min(1, Math.max(0, (reach - a.y) / h)) : 1
        path.style.strokeDashoffset = String(1 - done)
        if (motion && done > 0 && done < 1) {
          const tip = path.getPointAtLength(path.getTotalLength() * done)
          dot.setAttribute('cx', String(tip.x))
          dot.setAttribute('cy', String(tip.y))
          dot.style.opacity = '1'
        }
      })
    }
    const ask = () => void (frame ||= requestAnimationFrame(draw))
    const observer = new ResizeObserver(ask)
    observer.observe(page)
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    ask()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      removeEventListener('scroll', ask)
      removeEventListener('resize', ask)
    }
  }, [motion])
  return (
    <svg className="page-thread" ref={ref} aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} pathLength={1} />
      ))}
      <circle r={7} style={{ opacity: 0 }} />
    </svg>
  )
}
