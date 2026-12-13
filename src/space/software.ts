import * as T from 'three'

// For browsers with WebGL disabled. Rasterize the same Three scene, using
// the orthographic camera, indexed buffers, depth and studio lights. Only
// the materials in this scene (opaque Phong and soft contacts) are needed.
function lighting(scene: T.Scene, camera: T.OrthographicCamera) {
  const lights = scene.children.filter(
    (node): node is T.DirectionalLight => node instanceof T.DirectionalLight,
  )
  const sky = scene.children.find(
    (node): node is T.HemisphereLight => node instanceof T.HemisphereLight,
  )!
  const sources = lights.map((light) => {
    const direction = light.position.clone().normalize()
    const half = direction.clone().add(camera.position.clone().normalize()).normalize()
    const energy = light.color.clone().multiplyScalar(light.intensity / Math.PI)
    return { direction, half, energy }
  })
  const values = new Float32Array(128 * 128 * 4)
  const n = new T.Vector3()
  // A view-space normal lookup avoids evaluating lights per triangle.
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 128; i++) {
      const x = i / 63.5 - 1,
        y = j / 63.5 - 1
      n.set(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)))
        .normalize()
        .applyQuaternion(camera.quaternion)
      const diffuse = sky.groundColor
        .clone()
        .lerp(sky.color, 0.5 + 0.5 * n.y)
        .multiplyScalar(sky.intensity / Math.PI)
      let gloss = 0
      for (const { direction, half, energy } of sources) {
        const amount = Math.max(0, n.dot(direction))
        diffuse.r += energy.r * amount
        diffuse.g += energy.g * amount
        diffuse.b += energy.b * amount
        gloss += energy.g * amount * Math.max(0, n.dot(half)) ** 20 * 2.75
      }
      const k = (j * 128 + i) * 4
      values[k] = diffuse.r
      values[k + 1] = diffuse.g
      values[k + 2] = diffuse.b
      values[k + 3] = gloss
    }
  return values
}

const encode = (x: number) => 255 * Math.max(0, 1.055 * x ** (1 / 2.4) - 0.055)
const palette = Float32Array.from({ length: 1025 }, (_, i) => encode(i / 1024))
const srgb = (x: number) => palette[Math.max(0, Math.min(1024, Math.round(x * 1024)))]

// Keep bright surfaces distinct from the white background with Three's
// Khronos neutral highlight roll-off, also used by the WebGL renderer.
function shadeVertex(v: Float32Array, k: number, r: number, g: number, b: number) {
  const black = Math.min(r, g, b)
  const offset = black < 0.08 ? black - 6.25 * black * black : 0.04
  const peak = Math.max(r, g, b) - offset
  const shoulder = peak < 0.76 ? peak : 1 - 0.0576 / (peak - 0.52)
  const sat = 1 / (1 + 0.15 * (peak - shoulder))
  const scale = peak > 0 ? (shoulder * sat) / peak : 0
  const white = shoulder * (1 - sat)
  v[k + 3] = srgb((r - offset) * scale + white)
  v[k + 4] = srgb((g - offset) * scale + white)
  v[k + 5] = srgb((b - offset) * scale + white)
}

export function software(canvas: HTMLCanvasElement, scene: T.Scene, camera: T.OrthographicCamera) {
  const ctx = canvas.getContext('2d', { alpha: false })!
  const light = lighting(scene, camera)
  const modelView = new T.Matrix4(),
    normal = new T.Matrix3(),
    projection = new T.Matrix4()
  let width = 0,
    height = 0
  let pixels: ImageData, depth: Float32Array
  let vertices = new Float32Array(0)

  function draw(obj: T.Mesh) {
    const { position, normal: n } = obj.geometry.attributes
    const count = position.count,
      pts = position.array
    const mat = obj.material as T.MeshPhongMaterial
    const { r, g, b } = mat.color
    const shadow = mat.transparent
    if (vertices.length < count * 6) vertices = new Float32Array(count * 6)
    const v = vertices,
      data = pixels.data
    modelView.multiplyMatrices(camera.matrixWorldInverse, obj.matrixWorld)
    normal.getNormalMatrix(modelView)
    const m = projection.multiplyMatrices(camera.projectionMatrix, modelView).elements
    const a = normal.elements
    const specular = mat.specular?.g ?? 0
    for (let i = 0; i < count; i++) {
      const s = i * 3,
        k = i * 6,
        x = pts[s],
        y = pts[s + 1],
        z = pts[s + 2]
      v[k] = (m[0] * x + m[4] * y + m[8] * z + m[12] + 1) * width * 0.5
      v[k + 1] = (1 - m[1] * x - m[5] * y - m[9] * z - m[13]) * height * 0.5
      v[k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      if (shadow) {
        v[k + 3] = x
        v[k + 4] = y
        continue
      }
      const u = n.array[s],
        p = n.array[s + 1],
        q = n.array[s + 2]
      const nx = a[0] * u + a[3] * p + a[6] * q,
        ny = a[1] * u + a[4] * p + a[7] * q,
        nz = a[2] * u + a[5] * p + a[8] * q
      const scale = 63.5 / Math.sqrt(nx * nx + ny * ny + nz * nz || 1)
      const slot = 4 * (((64 + nx * scale) | 0) + 128 * ((64 + ny * scale) | 0))
      const gloss = light[slot + 3] * specular
      shadeVertex(
        v,
        k,
        r * light[slot] + gloss,
        g * light[slot + 1] + gloss,
        b * light[slot + 2] + gloss,
      )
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
      for (let py = top; py <= bottom; py++)
        for (let px = left; px <= right; px++) {
          const sx = px + 0.5 - x,
            sy = py + 0.5 - y
          const u = (sx * ey - sy * ex) / det,
            w = (sy * dx - sx * dy) / det,
            h = 1 - u - w
          if (u < 0 || w < 0 || h < 0) continue
          const offset = py * width + px,
            j = offset * 4
          const z = h * v[a + 2] + u * v[b + 2] + w * v[c + 2]
          if (z > depth[offset]) continue
          const red = h * v[a + 3] + u * v[b + 3] + w * v[c + 3],
            green = h * v[a + 4] + u * v[b + 4] + w * v[c + 4]
          if (shadow) {
            const dist = 1 - red * red - green * green
            if (dist <= 0) continue
            const alpha = mat.opacity * dist * dist * dist
            data[j] += (73 - data[j]) * alpha
            data[j + 1] += (67 - data[j + 1]) * alpha
            data[j + 2] += (111 - data[j + 2]) * alpha
          } else {
            depth[offset] = z
            data[j] = red
            data[j + 1] = green
            data[j + 2] = h * v[a + 5] + u * v[b + 5] + w * v[c + 5]
          }
        }
    }
  }
  const shadows: T.Mesh[] = []
  return {
    fps: 18,
    resize(w: number, h: number) {
      const ratio = Math.min(2, Math.sqrt(3200000 / (w * h)))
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
