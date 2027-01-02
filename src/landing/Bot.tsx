import { useEffect, useRef } from 'react'
import { motionOn } from './motion.ts'
import grain from './grain.png'

export const kinds = ['circle', 'cloud', 'ghost', 'triangle', 'hexagon'] as const
export type Kind = (typeof kinds)[number]
/** The job each bot has everywhere on the page. Never name a bot after an AI company or its model. */
export const names: Record<Kind, string> = {
  circle: 'Planner',
  cloud: 'Storyteller',
  ghost: 'Devil’s advocate',
  triangle: 'Critic',
  hexagon: 'Editor',
}

type Point = [number, number]
// Straight sides with true round corners, clockwise.
function rounded(points: Point[], r: number) {
  return (
    points
      .map((p, i) => {
        const a = points.at(i - 1)!
        const b = points[(i + 1) % points.length]
        const unit = (q: Point): Point => {
          const d = Math.hypot(q[0] - p[0], q[1] - p[1])
          return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]
        }
        const u = unit(a)
        const v = unit(b)
        const cut = r / Math.tan(Math.acos(u[0] * v[0] + u[1] * v[1]) / 2)
        const at = (w: Point) => (p[0] + w[0] * cut).toFixed(1) + ' ' + (p[1] + w[1] * cut).toFixed(1)
        return (i ? 'L' : 'M') + at(u) + 'A' + r + ' ' + r + ' 0 0 1 ' + at(v)
      })
      .join('') + 'Z'
  )
}
// Outlines and resting faces are traced from the owner's artwork, centred on 0,0 and about 200 across.
// `mid` and `reach` keep the eyes inside the outline wherever it looks.
const shapes: Record<Kind, { d: string; face: Point; tilt: number; mid: Point; reach: Point }> = {
  circle: {
    d: 'M0-84A84 84 0 0 1 0 84A84 84 0 0 1 0-84Z',
    face: [28, -16],
    tilt: -20,
    mid: [0, 0],
    reach: [40, 36],
  },
  cloud: {
    d: 'M-80.3 63.9A60 60 0 0 1-57.7-53.5A67 67 0 0 1 73-23A60 60 0 1 1 53.2 95.4Z',
    face: [-8, 11],
    tilt: 19,
    mid: [2, 14],
    reach: [46, 24],
  },
  ghost: {
    d: 'M2.5 -100.5C8.3 -101.4 13.8 -101.4 19.5 -100.7C25.2 -100 30.8 -98.6 36.5 -96.4C42.2 -94.1 48.2 -91.4 53.6 -87C59 -82.6 65.1 -75.7 68.9 -70C72.7 -64.3 74.9 -58.7 76.7 -53C78.4 -47.3 79 -41.7 79.6 -36C80.3 -30.3 80.4 -24.8 80.6 -19C80.7 -13.1 80.3 -6.8 80.5 -1C80.7 4.8 81.2 10.3 81.9 16C82.7 21.6 83.1 27.1 84.8 33C86.6 38.8 89.1 45.1 92.6 51C96.1 56.8 104.2 62.4 105.7 68C107.1 73.5 104.9 80.5 101.4 84.2C97.8 87.8 90.3 87.2 84.5 89.9C78.7 92.5 72.3 98.5 66.5 100.2C60.7 101.9 55.2 101.5 49.5 100.3C43.9 99.1 38.4 95.1 32.5 93.1C26.7 91.1 20.4 88.2 14.5 88.6C8.7 89.1 3.1 94.2 -2.5 95.9C-8.2 97.6 -13.9 99.1 -19.6 98.9C-25.2 98.8 -30.8 98.2 -36.5 95.1C-42.2 92.1 -48.2 84.1 -53.8 80.8C-59.5 77.5 -64.9 76.2 -70.5 75C-76.1 73.9 -81.8 75.2 -87.4 73.8C-93 72.4 -100.9 70.8 -104.1 66.7C-107.3 62.5 -108.6 54 -106.6 48.8C-104.7 43.7 -97.4 40.6 -92.4 35.8C-87.5 31 -80.9 25.6 -76.7 20C-72.5 14.3 -69.8 7.8 -67.3 2C-64.8 -3.8 -63.4 -9.3 -61.7 -15C-60.1 -20.6 -58.8 -26.3 -57.4 -32C-56 -37.7 -55.4 -43.2 -53.4 -49C-51.4 -54.8 -49 -61.2 -45.5 -67C-42.1 -72.8 -37.5 -79.1 -32.5 -83.8C-27.5 -88.5 -21.3 -92.5 -15.5 -95.2C-9.7 -98 -3.3 -99.6 2.5 -100.5Z',
    face: [-17, -18],
    tilt: 20,
    mid: [9, -18],
    reach: [26, 30],
  },
  triangle: {
    d: rounded(
      [
        [11.4, -120],
        [117.4, 104.7],
        [-122.3, 80.2],
      ],
      17,
    ),
    face: [-22, 5],
    tilt: 25,
    mid: [-2, 18],
    reach: [26, 14],
  },
  hexagon: {
    d: rounded(
      [
        [-54, -77.2],
        [38.9, -87.6],
        [96.7, -8.4],
        [55.2, 78.6],
        [-39.2, 87.5],
        [-96.5, 7.3],
      ],
      22,
    ),
    face: [31, -15],
    tilt: -22,
    mid: [0, 0],
    reach: [40, 34],
  },
}

// One pointer listener moves every face on the page.
const faces = new Map<SVGGElement, { home: Point; kind: Kind }>()
let queued = false
let settle: ReturnType<typeof setTimeout>
function rest() {
  for (const face of faces.keys()) face.style.transform = ''
}
function watch(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || queued || !motionOn()) return
  queued = true
  requestAnimationFrame(() => {
    queued = false
    for (const [face, { home, kind }] of faces) {
      const box = face.ownerSVGElement?.getBoundingClientRect()
      if (!box || box.bottom < 0 || box.top > innerHeight) continue
      const at = face.parentElement!.getBoundingClientRect()
      const dx = e.clientX - (at.left + at.width / 2)
      const dy = e.clientY - (at.top + at.height / 2)
      const far = Math.max(Math.hypot(dx, dy), at.width / 2)
      const { mid, reach } = shapes[kind]
      const x = mid[0] + (dx / far) * reach[0] - home[0]
      const y = mid[1] + (dy / far) * reach[1] - home[1]
      face.style.transform = 'translate(' + x + 'px,' + y + 'px)'
    }
    clearTimeout(settle)
    settle = setTimeout(rest, 2600)
  })
}

export type Eyes = 'open' | 'happy' | 'shut'
type ShapeProps = {
  kind: Kind
  /** Where it looks at rest, each from -1 to 1. Left out, it uses the face in the artwork. */
  look?: Point
  eyes?: Eyes
  /** Follow the mouse. Turn off when the bot is looking at something on purpose. */
  track?: boolean
}
/** The bot as a <g>, for use inside a larger <svg>. Centred on 0,0 and about 200 units across. */
export function BotShape({ kind, look, eyes = 'open', track = true }: ShapeProps) {
  const ref = useRef<SVGGElement>(null)
  const { d, face, tilt, mid, reach } = shapes[kind]
  const x = look ? mid[0] + look[0] * reach[0] : face[0]
  const y = look ? mid[1] + look[1] * reach[1] : face[1]
  useEffect(() => {
    const node = ref.current!
    if (!track) return
    if (!faces.size) addEventListener('pointermove', watch, { passive: true })
    faces.set(node, { home: [x, y], kind })
    return () => {
      faces.delete(node)
      node.style.transform = ''
      if (!faces.size) removeEventListener('pointermove', watch)
    }
  }, [track, x, y, kind])
  return (
    <g className={'bot bot-' + kind}>
      <path className="bot-body" d={d} />
      <path fill="url(#grain)" d={d} />
      <g className="bot-face" ref={ref}>
        <g
          className={'bot-eyes is-' + eyes}
          style={{
            transform:
              'translate(' + x + 'px,' + y + 'px) rotate(' + (look ? look[0] * look[1] * 20 : tilt) + 'deg)',
          }}
        >
          {eyes === 'open' ? (
            <>
              <circle cx={-22} r={9.6} />
              <circle cx={22} r={9.6} />
            </>
          ) : (
            <path
              d={eyes === 'happy' ? 'M-32 5Q-22-11-12 5M12 5Q22-11 32 5' : 'M-32 0Q-22 6-12 0M12 0Q22 6 32 0'}
            />
          )}
        </g>
      </g>
    </g>
  )
}
/** The bot on its own. Size it with CSS width. Decorative: name it in the text beside it. */
export function Bot({ className = '', ...shape }: ShapeProps & { className?: string }) {
  return (
    <svg className={'bot-svg ' + className} viewBox="-130 -125 260 250" aria-hidden="true">
      <BotShape {...shape} />
    </svg>
  )
}
/** The paper texture every bot is filled with. Rendered once, at the top of the page. */
export function Grain() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id="grain" width="110" height="110" patternUnits="userSpaceOnUse">
          <image href={grain} width="110" height="110" />
        </pattern>
      </defs>
    </svg>
  )
}
