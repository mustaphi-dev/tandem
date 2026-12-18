import { arrange, type Point } from '../studio.ts'
import { buildWorkshop } from './workshop.ts'
import { createSurface } from './surface.ts'

export async function mountStudio(
  host: HTMLElement,
  copy: HTMLElement,
  nav: HTMLElement,
  signal: AbortSignal,
) {
  const { scene, layout } = buildWorkshop()
  const { camera, canvas, renderer, dispose } = await createSurface(scene)
  if (signal.aborted) return dispose()
  host.append(canvas)

  let pointer: Point | null = null
  let active = false,
    lost = false,
    frame = 0,
    previous = 0,
    time = 0
  let update: ReturnType<typeof layout> | undefined
  function resize() {
    const { width, height, top: offset } = host.getBoundingClientRect()
    if (!width || !height) return
    const bounds = copy.getBoundingClientRect()
    const plan = arrange({
      width,
      height,
      top: bounds.top - offset,
      bottom: bounds.bottom - offset,
      boxWidth: bounds.width,
      nav: nav.getBoundingClientRect().bottom - offset,
    })
    Object.assign(camera, {
      left: -width / 2,
      right: width / 2,
      top: height / 2,
      bottom: -height / 2,
    })
    camera.updateProjectionMatrix()
    renderer.resize(width, height)
    update = layout(plan, width, height)
    update(time, 0, null)
    renderer.render()
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (!update || now - previous < 1000 / renderer.fps - 1) return
    const dt = Math.min(0.08, (now - previous) / 1000)
    previous = now
    time += dt
    update(time, dt, pointer)
    renderer.render()
  }
  function sync() {
    cancelAnimationFrame(frame)
    previous = 0
    if (active && !document.hidden && !lost) frame = requestAnimationFrame(tick)
  }
  const observer = new ResizeObserver(resize)
  for (const node of [host, copy, nav]) observer.observe(node)
  const stage = host.parentElement!
  stage.addEventListener('pointermove', (e) => {
    if (active && e.pointerType === 'mouse')
      pointer = { x: e.clientX, y: e.clientY + (stage.parentElement?.scrollTop ?? 0) }
  })
  stage.addEventListener('pointerleave', () => {
    pointer = null
  })
  canvas.addEventListener('webglcontextlost', () => {
    lost = true
    sync()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    resize()
    sync()
  })
  document.addEventListener('visibilitychange', sync, { signal })
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      dispose()
    },
    { once: true },
  )
  return (play: boolean) => {
    active = play
    if (!play) pointer = null
    sync()
  }
}
