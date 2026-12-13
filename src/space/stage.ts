import * as T from 'three'
import { arrange, type Point } from '../studio.ts'
import { buildWorkshop } from './workshop.ts'
import { sinPitch, elevation } from './solids.ts'

function graphics(canvas: HTMLCanvasElement, scene: T.Scene, camera: T.OrthographicCamera) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  })
  if (!context) return
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  renderer.setClearColor(0xffffff)
  renderer.toneMapping = T.NeutralToneMapping
  return {
    fps: 30,
    resize(w: number, h: number) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(5_000_000 / (w * h))))
      renderer.setSize(w, h, false)
    },
    render() {
      renderer.render(scene, camera)
    },
  }
}

export async function mountStudio(host: HTMLElement, copy: HTMLElement, nav: HTMLElement) {
  const { scene, layout } = buildWorkshop()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 50000)
  camera.position.set(0, 20000 * sinPitch, 20000 * Math.cos(elevation))
  camera.lookAt(0, 0, 0)
  let canvas = document.createElement('canvas')
  let gl: ReturnType<typeof graphics>
  try {
    gl = graphics(canvas, scene, camera)
  } catch {
    // Some drivers create a context but fail renderer initialization.
    // A canvas with a GL context cannot subsequently acquire a 2D context.
    canvas = document.createElement('canvas')
  }
  const renderer = gl ?? (await import('./software.ts')).software(canvas, scene, camera)
  canvas.dataset.engine = 'three.js r' + T.REVISION
  canvas.dataset.renderer = gl ? 'WebGL2' : 'software'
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
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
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
  document.addEventListener('visibilitychange', sync)
  return (play: boolean) => {
    active = play
    if (!play) pointer = null
    sync()
  }
}
