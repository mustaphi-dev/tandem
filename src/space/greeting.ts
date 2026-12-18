import * as T from 'three'
import { agent } from './agents.ts'
import { books, mug, plant, plinth } from './props.ts'
import { group, paint } from './solids.ts'
import { createSurface } from './surface.ts'

export function frameGreeting(width: number, height: number) {
  const scale = Math.min(width / 360, height / 296)
  const x = width / (2 * scale),
    y = height / (2 * scale)
  return { left: -x, right: x, top: 82 + y, bottom: 82 - y }
}

export function buildGreeting() {
  const scene = new T.Scene()
  const studio = group(scene)
  const desk = plinth(studio, -39, -34, 122, 111, 0.32, 0xd7cdff)
  const seat = plinth(studio, 86, 12, 98, 67, -0.38, paint.white)
  mug(desk, -44, 111, 22)
  plant(studio, -125, 54)
  books(studio, 50, 109)
  const poses = [
    agent(desk, 'ghost', paint.porcelain, 'type', 4, 111, -2, 1.12, 0),
    agent(seat, 'bun', paint.butter, 'read', 0, 67, 31, 0.97, 0),
    agent(studio, 'orb', paint.purple, 'wave', -31, 0, 111, 1.05, 0.02, 1),
  ]
  const eyes: T.Object3D[] = []
  studio.traverse((part) => {
    if (part.name === 'Eye') eyes.push(part)
  })
  function pose(time: number, dt: number, privacy: boolean) {
    for (const move of poses) move(time, dt, null, 1)
    // Let the agents look away together without ever reading the password.
    if (privacy || time >= 4) for (const eye of eyes) eye.scale.y = privacy ? 0.115 : 1
  }
  return { scene, pose }
}

export async function mountGreeting(host: HTMLElement, signal: AbortSignal) {
  const { scene, pose } = buildGreeting()
  const { canvas, renderer, camera, dispose } = await createSurface(scene)
  if (signal.aborted) return dispose()
  host.append(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = false
  try {
    paused = localStorage.getItem('tandem.motion') === 'off'
  } catch {}
  let frame = 0,
    previous = 0,
    time = 0,
    ready = false
  function draw(dt: number) {
    pose(time, dt, host.dataset.privacy === 'true')
    renderer.render()
  }
  // A brief wave on arrival, then a still portrait while the form is in use.
  function tick(now: number) {
    if (now - previous >= 1000 / renderer.fps - 1) {
      const dt = Math.min((now - previous) / 1000, 0.08)
      previous = now
      time += dt
      draw(dt)
    }
    if (time < 4) frame = requestAnimationFrame(tick)
  }
  function refresh() {
    cancelAnimationFrame(frame)
    if (!ready || document.hidden) return
    draw(0)
    if (!paused && !reduced.matches && time < 4) frame = requestAnimationFrame(tick)
  }
  function resize() {
    const { width, height } = host.getBoundingClientRect()
    ready = width > 0 && height > 0
    if (ready) {
      Object.assign(camera, frameGreeting(width, height))
      camera.updateProjectionMatrix()
      renderer.resize(width, height)
    }
    refresh()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const privacy = new MutationObserver(refresh)
  privacy.observe(host, { attributeFilter: ['data-privacy'] })
  reduced.addEventListener('change', refresh, { signal })
  document.addEventListener('visibilitychange', refresh, { signal })
  canvas.addEventListener('webglcontextrestored', resize, { signal })
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      privacy.disconnect()
      dispose()
    },
    { once: true },
  )
}
