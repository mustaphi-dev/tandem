import { memo, useLayoutEffect, useRef, type RefObject } from 'react'
import { arrange, type Point } from '../studio.ts'
import { animateScene } from './motion.ts'
import { stations, Portrait, Disconnected } from './Stations'

type Elements = {
  header: RefObject<HTMLElement | null>
  copy: RefObject<HTMLElement | null>
}

function useScene(elements?: Elements) {
  const ref = useRef<SVGSVGElement>(null)
  const header = elements?.header,
    copy = elements?.copy
  useLayoutEffect(() => {
    const svg = ref.current!,
      host = svg.parentElement!
    const portrait = !copy
    const layout = animateScene(svg, portrait)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let pointer: Point | null = null
    let tick: ReturnType<typeof layout>
    let time = 0,
      previous = 0,
      frame = 0
    // Let the account illustration settle while the user fills in the form.
    let restAt = portrait ? 4 : Infinity
    const draw = (dt: number) => tick(time, dt, pointer, host.dataset.privacy === 'true')
    const playing = () => !document.hidden && !reduced.matches && host.dataset.motion !== 'off'
    function play(now: number) {
      if (now - previous >= 1000 / 40 - 1) {
        const dt = previous ? Math.min(0.065, (now - previous) / 1000) : 0
        previous = now
        time += dt
        draw(time < restAt ? dt : 0)
      }
      frame = time < restAt ? requestAnimationFrame(play) : 0
    }
    function sync() {
      cancelAnimationFrame(frame)
      frame = 0
      previous = 0
      if (!tick || document.hidden) return
      if (!playing()) pointer = null
      draw(0)
      if (playing() && time < restAt) frame = requestAnimationFrame(play)
    }
    function resize() {
      const viewport = svg.getBoundingClientRect()
      if (!viewport.width || !viewport.height) return
      if (header && copy) {
        const box = copy.current!.getBoundingClientRect()
        tick = layout(
          arrange({
            width: viewport.width,
            height: viewport.height,
            nav: header.current!.getBoundingClientRect().bottom - viewport.top,
            top: box.top - viewport.top,
            bottom: box.bottom - viewport.top,
            boxWidth: box.width,
          }),
        )
      } else tick = layout({ portrait: { x: 0, y: 0, scale: 1 } })
      sync()
    }
    const controller = new AbortController()
    const { signal } = controller
    const observer = new ResizeObserver(resize)
    observer.observe(svg)
    if (header && copy) {
      observer.observe(header.current!)
      observer.observe(copy.current!)
    }
    const stage = host.parentElement!
    function lookAt(point: Point | null) {
      pointer = point
      if (!portrait) return
      restAt = Math.max(restAt, time + 1.25)
      if (!frame) {
        previous = performance.now()
        frame = requestAnimationFrame(play)
      }
    }
    stage.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse' || !tick || !playing()) return
        const toScreen = svg.getScreenCTM()
        if (!toScreen) return
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(toScreen.inverse())
        if (
          portrait &&
          (point.x < 0 || point.x > 360 || point.y < 0 || point.y > svg.viewBox.baseVal.height)
        ) {
          if (pointer) lookAt(null)
          return
        }
        lookAt(point)
      },
      { signal },
    )
    stage.addEventListener(
      'pointerleave',
      () => {
        if (pointer && playing()) lookAt(null)
      },
      { signal },
    )
    const state = new MutationObserver(sync)
    state.observe(host, { attributeFilter: ['data-motion', 'data-privacy'] })
    document.addEventListener('visibilitychange', sync, { signal })
    reduced.addEventListener('change', sync, { signal })
    resize()
    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
      observer.disconnect()
      state.disconnect()
    }
  }, [header, copy])
  return ref
}

export const Workshop = memo(function Workshop({
  motion,
  ...elements
}: Elements & { motion: boolean }) {
  const svg = useScene(elements)
  return (
    <div className="scene" aria-hidden="true" data-motion={motion ? 'on' : 'off'}>
      <svg ref={svg} focusable="false">
        {Object.entries(stations).map(([id, children]) => (
          <g key={id} data-station={id}>
            {children}
          </g>
        ))}
      </svg>
    </div>
  )
})

export function Greeting({
  privacy = false,
  disconnected = false,
}: {
  privacy?: boolean
  disconnected?: boolean
}) {
  const svg = useScene()
  let motion = 'on'
  try {
    motion = localStorage.getItem('tandem.motion') ?? 'on'
  } catch {}
  return (
    <div className="auth-art" aria-hidden="true" data-privacy={privacy} data-motion={motion}>
      <svg ref={svg} viewBox={disconnected ? '0 0 360 152' : '0 0 360 296'} focusable="false">
        <g data-station="portrait">{disconnected ? <Disconnected /> : <Portrait />}</g>
      </svg>
    </div>
  )
}
