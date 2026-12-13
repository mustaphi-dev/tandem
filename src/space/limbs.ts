import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mesh } from './solids.ts'
import { occlude } from './finish.ts'

// A continuous tapered sleeve follows a quadratic bend. A single surface
// keeps the light rolling over a flexed knee or elbow, including in profile.
const rings = 7,
  sides = 16
const radial = Array.from({ length: sides }, (_, i) => {
  const angle = (i * Math.PI * 2) / sides
  return [Math.cos(angle), Math.sin(angle)]
})
export function limb(parent: T.Group, color: number, radius: number, leg = false) {
  const geo = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array((rings + 1) * sides * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const normals = positions.clone()
  const indices: number[] = []
  const colors = new Float32Array(positions.array.length)
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    // Occlusion at the socket and where the wrist or ankle meets its pad.
    const light = 1 - (leg ? 0.51 : 0.35) * (1 - t) ** 2 - 0.28 * t ** 4
    colors.fill(light * light, i * sides * 3, (i + 1) * sides * 3)
    if (i === rings) continue
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides)
      indices.push(a, b, b + sides, a, b + sides, a + sides)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', positions)
  geo.setAttribute('normal', normals)
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  const sleeve = mesh(parent, geo, color)
  sleeve.frustumCulled = false
  const along = new T.Vector3(),
    across = new T.Vector3(),
    up = new T.Vector3()
  const center = new T.Vector3(),
    normal = new T.Vector3()
  return (a: T.Vector3, bend: T.Vector3, b: T.Vector3) => {
    for (let i = 0; i <= rings; i++) {
      const t = i / rings,
        u = 1 - t
      center
        .copy(a)
        .multiplyScalar(u * u)
        .addScaledVector(bend, 2 * u * t)
        .addScaledVector(b, t * t)
      along
        .copy(bend)
        .multiplyScalar(u - t)
        .addScaledVector(a, -u)
        .addScaledVector(b, t)
        .normalize()
      if (i === 0) {
        if (Math.abs(along.z) > 0.9) up.set(0, 1, 0)
        else up.set(0, 0, 1)
      }
      across.crossVectors(up, along).normalize()
      up.crossVectors(along, across)
      const width = radius * (1 + 0.18 * u * u + 0.1 * t * t)
      for (let j = 0; j < sides; j++) {
        const [x, y] = radial[j]
        normal.copy(across).multiplyScalar(x).addScaledVector(up, y)
        const k = i * sides + j
        positions.setXYZ(
          k,
          center.x + width * normal.x,
          center.y + width * normal.y,
          center.z + width * normal.z,
        )
        normals.setXYZ(k, normal.x, normal.y, normal.z)
      }
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
}

function shoe() {
  const shell = new T.SphereGeometry(1, 28, 18)
  shell.deleteAttribute('normal')
  shell.deleteAttribute('uv')
  const geo = mergeVertices(shell)
  const points = geo.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    // A round toe, higher heel and a flattened sole on the ground plane.
    const h = y < 0 ? -7.5 * (1 - (1 + y) ** 1.55) : y * (8.4 - 3.8 * z)
    points.setXYZ(i, x * (10 + 0.8 * z), h, z * 12.7 + 2)
  }
  geo.computeVertexNormals()
  return occlude(
    geo,
    (x, y, z) =>
      0.28 * Math.exp(-(x * x + (z + 1) ** 2) / 48) * Math.max(0, y / 8) +
      0.18 * Math.max(0, -y / 7.5) ** 4,
  )
}
export const shoeGeometry = shoe()
