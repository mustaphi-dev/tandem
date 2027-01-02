import { useEffect, useRef } from 'react'
import { useMotion } from './motion.ts'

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
      // The message rides a little below the middle of the window.
      const reach = innerHeight * 0.62 - origin.top
      dot.style.opacity = '0'
      paths.forEach((path, i) => {
        const pair = pairs[i]
        path.style.display = pair ? '' : 'none'
        if (!pair) return
        const [a, b] = pair
        const h = b.y - a.y
        const r = Math.min(46, h / 7, page.clientWidth / 14)
        // Every other stretch ties the same loop as the thread in the hero.
        const x = (a.x + b.x) / 2
        const y = a.y + h * 0.5
        path.setAttribute(
          'd',
          i % 2 || h < 180
            ? `M${a.x} ${a.y}C${a.x} ${a.y + h * 0.55} ${b.x} ${b.y - h * 0.55} ${b.x} ${b.y}`
            : `M${a.x} ${a.y}C${a.x} ${a.y + h * 0.3} ${x + r * 1.9} ${y + r} ${x} ${y + r}` +
                `C${x - r * 1.5} ${y + r} ${x - r * 1.3} ${y - r} ${x} ${y - r}` +
                `C${x + r * 1.5} ${y - r} ${b.x} ${y + r * 0.6} ${b.x} ${b.y}`,
        )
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
