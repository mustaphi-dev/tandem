import * as T from 'three'
import { size } from './finish.ts'

// Rasterize the same Three meshes when WebGL is unavailable. Interpolate
// normals, then look up the finish per pixel to retain even small highlights.
export function software(canvas: HTMLCanvasElement, scene: T.Scene, camera: T.OrthographicCamera) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const modelView = new T.Matrix4(),
    normal = new T.Matrix3(),
    projection = new T.Matrix4()
  let width = 0,
    height = 0
  let pixels: ImageData, depth: Float32Array
  let vertices = new Float32Array(0)

  // Contact shadows are projected discs. Scan their exact horizontal span
  // instead of rasterizing two large, mostly transparent triangles each.
  function contact(m: number[], opacity: number) {
    const data = pixels.data
    const a = m[0] * width * 0.5,
      b = m[4] * width * 0.5
    const c = -m[1] * height * 0.5,
      d = -m[5] * height * 0.5
    const cx = (1 + m[12]) * width * 0.5 - 0.5,
      cy = (1 - m[13]) * height * 0.5 - 0.5
    const det = a * d - b * c,
      radius = Math.hypot(c, d)
    if (det >= -1e-6) return
    const top = Math.max(0, Math.ceil(cy - radius)),
      bottom = Math.min(height - 1, Math.floor(cy + radius))
    for (let py = top; py <= bottom; py++) {
      const y = py - cy
      const center = cx + ((a * c + b * d) * y) / (radius * radius)
      const span = (-det / radius) * Math.sqrt(Math.max(0, 1 - (y * y) / (radius * radius)))
      const end = Math.min(width - 1, Math.floor(center + span))
      for (let px = Math.max(0, Math.ceil(center - span)); px <= end; px++) {
        const dx = px - cx,
          u = (d * dx - b * y) / det,
          v = (a * y - c * dx) / det
        const offset = py * width + px
        if (m[2] * u + m[6] * v + m[14] > depth[offset]) continue
        const dist = 1 - u * u - v * v,
          alpha = opacity * dist * dist * dist
        const j = offset * 4
        data[j] += (73 - data[j]) * alpha
        data[j + 1] += (67 - data[j + 1]) * alpha
        data[j + 2] += (111 - data[j + 2]) * alpha
      }
    }
  }
  function draw(obj: T.Mesh) {
    const { position, normal: n } = obj.geometry.attributes
    const count = position.count,
      pts = position.array
    const mat = obj.material as T.MeshMatcapMaterial
    const surface = mat.matcap?.image.data
    const ambient = obj.geometry.attributes.color?.array
    if (vertices.length < count * 6) vertices = new Float32Array(count * 6)
    const v = vertices,
      data = pixels.data
    modelView.multiplyMatrices(camera.matrixWorldInverse, obj.matrixWorld)
    const m = projection.multiplyMatrices(camera.projectionMatrix, modelView).elements
    if (mat.transparent) return contact(m, mat.opacity)
    normal.getNormalMatrix(modelView)
    const a = normal.elements
    for (let i = 0; i < count; i++) {
      const s = i * 3,
        k = i * 6,
        x = pts[s],
        y = pts[s + 1],
        z = pts[s + 2]
      v[k] = (m[0] * x + m[4] * y + m[8] * z + m[12] + 1) * width * 0.5
      v[k + 1] = (1 - m[1] * x - m[5] * y - m[9] * z - m[13]) * height * 0.5
      v[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      const u = n.array[s],
        p = n.array[s + 1],
        q = n.array[s + 2]
      const nx = a[0] * u + a[3] * p + a[6] * q,
        ny = a[1] * u + a[4] * p + a[7] * q,
        nz = a[2] * u + a[5] * p + a[8] * q
      const scale = (size * 0.495) / Math.sqrt(nx * nx + ny * ny + nz * nz || 1)
      v[k + 3] = size * 0.5 + nx * scale
      v[k + 4] = size * 0.5 + ny * scale
      v[k + 5] = ambient ? Math.sqrt(ambient[s]) : 1
    }
    const idx = obj.geometry.index?.array
    const total = idx?.length ?? count
    for (let i = 0; i < total; i += 3) {
      const a = (idx ? idx[i] : i) * 6,
        b = (idx ? idx[i + 1] : i + 1) * 6,
        c = (idx ? idx[i + 2] : i + 2) * 6
      const x = v[a],
        y = v[a + 1],
        dx = v[b] - x,
        dy = v[b + 1] - y,
        ex = v[c] - x,
        ey = v[c + 1] - y
      const det = dx * ey - dy * ex
      if (det >= -1e-6) continue
      const left = Math.max(0, Math.ceil(Math.min(x, v[b], v[c]) - 0.5)),
        right = Math.min(width - 1, Math.floor(Math.max(x, v[b], v[c]) - 0.5))
      const top = Math.max(0, Math.ceil(Math.min(y, v[b + 1], v[c + 1]) - 0.5)),
        bottom = Math.min(height - 1, Math.floor(Math.max(y, v[b + 1], v[c + 1]) - 0.5))
      if (left > right || top > bottom) continue
      const inv = 1 / det
      for (let py = top; py <= bottom; py++)
        for (let px = left; px <= right; px++) {
          const sx = px + 0.5 - x,
            sy = py + 0.5 - y
          const u = (sx * ey - sy * ex) * inv,
            w = (sy * dx - sx * dy) * inv,
            h = 1 - u - w
          if (u < 0 || w < 0 || h < 0) continue
          const offset = py * width + px,
            j = offset * 4
          const z = h * v[a + 2] + u * v[b + 2] + w * v[c + 2]
          if (z > depth[offset]) continue
          const tx = h * v[a + 3] + u * v[b + 3] + w * v[c + 3],
            ty = h * v[a + 4] + u * v[b + 4] + w * v[c + 4]
          depth[offset] = z
          const sample = ((tx | 0) + size * (ty | 0)) * 4
          const ao = h * v[a + 5] + u * v[b + 5] + w * v[c + 5]
          data[j] = surface![sample] * ao
          data[j + 1] = surface![sample + 1] * ao
          data[j + 2] = surface![sample + 2] * ao
        }
    }
  }
  const shadows: T.Mesh[] = []
  return {
    fps: 18,
    resize(w: number, h: number) {
      const ratio = Math.min(2, Math.sqrt(9_500_000 / (w * h)))
      width = canvas.width = Math.round(w * ratio)
      height = canvas.height = Math.round(h * ratio)
      pixels = ctx.createImageData(width, height)
      depth = new Float32Array(width * height)
    },
    render() {
      scene.updateMatrixWorld()
      camera.updateMatrixWorld()
      pixels.data.fill(255)
      depth.fill(1)
      shadows.length = 0
      scene.traverseVisible((obj) => {
        if (obj instanceof T.Mesh) {
          if (obj.material.transparent) shadows.push(obj)
          else draw(obj)
        }
      })
      shadows.forEach(draw)
      ctx.putImageData(pixels, 0, 0)
    },
  }
}
