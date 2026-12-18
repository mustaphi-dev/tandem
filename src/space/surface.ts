import * as T from 'three'
import { elevation, sinPitch } from './solids.ts'

function graphics(canvas: HTMLCanvasElement, scene: T.Scene, camera: T.OrthographicCamera) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  })
  if (!context) return
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  renderer.setClearColor(0xffffff)
  return {
    fps: 30,
    dispose() {
      renderer.dispose()
      renderer.forceContextLoss()
    },
    resize(w: number, h: number) {
      renderer.setPixelRatio(
        Math.min(Math.max(devicePixelRatio, 1.75), 3, Math.sqrt(10_500_000 / (w * h))),
      )
      renderer.setSize(w, h, false)
    },
    render() {
      renderer.render(scene, camera)
    },
  }
}

// The landing page and sign-in portrait share the same camera, finishes and CPU fallback.
export async function createSurface(scene: T.Scene) {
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

  return {
    camera,
    canvas,
    renderer,
    dispose() {
      gl?.dispose()
      canvas.remove()
    },
  }
}
