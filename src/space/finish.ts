import * as T from 'three'

// An orthographic camera lets us bake the studio into a material capture.
// Store the lights once in view space. Both renderers then sample the same
// softboxes, floor reflection and edge light without a multi-pass effect.
export const size = 192
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const light = new Float32Array(size * size * 6)
for (let j = 0; j < size; j++) {
  for (let i = 0; i < size; i++) {
    let x = ((i + 0.5) / size - 0.5) / 0.495
    let y = ((j + 0.5) / size - 0.5) / 0.495
    const r = Math.hypot(x, y)
    if (r > 1) {
      x /= r
      y /= r
    }
    const z = Math.sqrt(Math.max(0, 1 - r * r))
    const n = (j * size + i) * 6
    // Broad, warm key over the left shoulder, cool fill at the right edge.
    const key = clamp(0.28 + 0.72 * (-0.5 * x + 0.51 * y + 0.7 * z))
    const fill = clamp(0.78 * x + 0.12 * y + 0.29 * z)
    const edge = clamp(0.48 * x + 0.75 * y - 0.48 * z)
    const bounce = clamp(-y - 0.56 * z)
    const value = 0.4 + 0.735 * key + 0.113 * fill + 0.29 * edge + 0.138 * bounce
    light[n] = value - 0.065 * (1 - key)
    light[n + 1] = value - 0.038 * (1 - key)
    light[n + 2] = value + 0.076 * (1 - key) + 0.035 * bounce
    const fresnel = (1 - z) ** 2.5
    const sheen = Math.exp(-((x + 0.37) ** 2 * 5 + (y - 0.54) ** 2 * 7))
    const softbox = Math.exp(-((x + 0.39) ** 2 * 19 + (y - 0.54) ** 2 * 32))
    const strip = Math.exp(-((x - 0.67) ** 2 * 23 + (y - 0.53) ** 2 * 14))
    const rim = 0.24 * clamp(y * 0.9 + 0.57 * x + 0.32) * (1 - z) ** 1.5
    light[n + 3] =
      0.108 * sheen + 0.265 * softbox + 0.235 * strip + rim + 0.096 * fresnel + 0.078 * bounce ** 3
    light[n + 4] = 0.43 * softbox ** 1.8 + 0.12 * sheen + 0.33 * strip ** 2 + 0.22 * fresnel
    light[n + 5] = 0.052 * (1 - key) + 0.055 * fill * fill + 0.06 * bounce * bounce
  }
}

export function finish(color: number, enamel: boolean, occluded: boolean) {
  const pixels = new Uint8ClampedArray(size * size * 4)
  const red = color >> 16,
    green = (color >> 8) & 255,
    blue = color & 255
  const chroma = clamp((Math.max(red, green, blue) - Math.min(red, green, blue)) / 120)
  // Coloured vinyl glows at grazing angles. Paper and silver roll off
  // towards white, retaining their edge against the seamless backdrop.
  const tint = (channel: number, value: number) => {
    const lift = (chroma * (1 - value) * channel) / 855
    const light = channel * (value + lift + 0.09 * (1 - chroma) * (1 - value))
    return light < 230 ? light : 230 + 24 * (1 - Math.exp(-(light - 230) / 24))
  }
  for (let i = 0; i < size * size; i++) {
    const n = i * 6
    const spec = light[n + (enamel ? 4 : 3)]
    const sky = light[n + 5]
    pixels[i * 4] = tint(red, light[n]) * (1 - spec) + 255 * spec + 46 * sky
    pixels[i * 4 + 1] = tint(green, light[n + 1]) * (1 - spec) + 251 * spec + 66 * sky
    pixels[i * 4 + 2] = tint(blue, light[n + 2]) * (1 - spec) + 255 * spec + 92 * sky
    pixels[i * 4 + 3] = 255
  }
  const texture = new T.DataTexture(new Uint8Array(pixels.buffer), size, size)
  texture.colorSpace = T.SRGBColorSpace
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return new T.MeshMatcapMaterial({
    matcap: texture,
    toneMapped: false,
    vertexColors: occluded,
  })
}

// Contact attenuation is baked on the sculpt, so it follows the character
// as it turns. Geometry shared between other props remains unmodified.
export function occlude(
  source: T.BufferGeometry,
  strength: (x: number, y: number, z: number) => number,
) {
  const geo = source.clone()
  const points = geo.getAttribute('position')
  const colors = new Float32Array(points.count * 3)
  for (let i = 0; i < points.count; i++) {
    const v = clamp(1 - strength(points.getX(i), points.getY(i), points.getZ(i)))
    colors.fill(v * v, i * 3, i * 3 + 3)
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geo
}
