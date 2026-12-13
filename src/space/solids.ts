import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const elevation = 0.366
export const sinPitch = Math.sin(elevation)
export const paint = {
  butter: 0xffbd27,
  jade: 0x32c8b4,
  purple: 0x8757fe,
  blue: 0x438bff,
  peach: 0xff8835,
  green: 0x69d987,
  pink: 0xff639f,
  porcelain: 0xdfdfff,
  paper: 0xfffefe,
  silver: 0xc7c9dc,
  white: 0xf1f1fc,
  slate: 0x76758f,
  ink: 0x3b394e,
}
const materials = new Map<number, T.MeshPhongMaterial>()
const geometries = new Map<string, T.BufferGeometry>()
function geometry(id: string, build: () => T.BufferGeometry) {
  if (!geometries.has(id)) geometries.set(id, build())
  return geometries.get(id)!
}
export function mesh(parent: T.Object3D, geo: T.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
  let mat = materials.get(color)
  if (!mat) {
    mat = new T.MeshPhongMaterial({
      color,
      shininess: 20,
      specular: color === paint.ink ? 0x111118 : 0x353541,
    })
    materials.set(color, mat)
  }
  const part = new T.Mesh(geo, mat)
  part.position.set(x, y, z)
  parent.add(part)
  return part
}
export function group(parent: T.Object3D, x = 0, y = 0, z = 0, yaw = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  node.rotation.y = yaw
  parent.add(node)
  return node
}
export function box(
  parent: T.Object3D,
  c: number,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  r = 0,
) {
  const geo = geometry([w, h, d, r].join('/'), () =>
    r ? new RoundedBoxGeometry(w, h, d, r > 4 ? 3 : 1, r) : new T.BoxGeometry(w, h, d),
  )
  return mesh(parent, geo, c, x, y, z)
}
export function ball(
  parent: T.Object3D,
  c: number,
  rx: number,
  ry: number,
  rz: number,
  x: number,
  y: number,
  z: number,
) {
  const node = mesh(
    parent,
    geometry('ball', () => new T.SphereGeometry(1, 16, 12)),
    c,
    x,
    y,
    z,
  )
  node.scale.set(rx, ry, rz)
  return node
}
export function cylinder(
  parent: T.Object3D,
  c: number,
  r: number,
  h: number,
  x: number,
  y: number,
  z: number,
  base = r,
) {
  return mesh(
    parent,
    geometry('c' + [r, h, base].join('/'), () => new T.CylinderGeometry(r, base, h, r > 12 ? 48 : 16)),
    c,
    x,
    y,
    z,
  )
}
export function hoop(
  parent: T.Object3D,
  c: number,
  r: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  arc = Math.PI * 2,
) {
  return mesh(
    parent,
    geometry('o' + [r, tube, arc].join('/'), () => new T.TorusGeometry(r, tube, 8, 32, arc)),
    c,
    x,
    y,
    z,
  )
}

// Soft contact patches sit on the actual floor and desk planes. All of
// them share a radial alpha map, including the ones under moving shoes.
function penumbra() {
  const size = 64,
    pixels = new Uint8Array(size * size * 4).fill(255)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / 32 - 1,
      y = (Math.floor(i / size) + 0.5) / 32 - 1
    pixels[4 * i + 3] = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 3)
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}
const soft = penumbra()
export function shade(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  rx: number,
  rz: number,
  strength = 0.22,
) {
  const node = new T.Mesh(
    geometry('shadow', () => new T.PlaneGeometry(2, 2)),
    new T.MeshBasicMaterial({
      map: soft,
      color: 0x49436f,
      transparent: true,
      opacity: strength,
      depthWrite: false,
    }),
  )
  node.rotation.x = -Math.PI / 2
  node.scale.set(rx, rz, 1)
  node.position.set(x, y + 0.28, z)
  node.name = 'Contact shadow'
  parent.add(node)
  return node
}

export function lightStage(scene: T.Scene) {
  const sky = new T.HemisphereLight(0xffffff, 0xd7d9ff, 1.84)
  const key = new T.DirectionalLight(0xfffbf4, 2.19)
  key.position.set(-4, 8, 5)
  const rim = new T.DirectionalLight(0xe6edff, 1.56)
  rim.position.set(4, 6, -6)
  const fill = new T.DirectionalLight(0xf5f8ff, 0.54)
  fill.position.set(4, 1, 5)
  scene.add(sky, key, rim, fill)
}

export type Shape = 'orb' | 'bun' | 'clover' | 'drop' | 'ghost' | 'heart' | 'capsule' | 'square'

// Loft closed, rounded contours around the front and back poles. Keeping
// the seam indexed gives a smooth normal through the entire silhouette.
function loft(shape: 'bun' | 'clover' | 'drop' | 'heart') {
  const outline = new T.Path()
  if (shape === 'bun') {
    outline.moveTo(0, 35)
    outline.bezierCurveTo(28, 35, 44, 10, 44, -24)
    outline.quadraticCurveTo(44, -33, 36, -33)
    outline.quadraticCurveTo(0, -36, -36, -33)
    outline.quadraticCurveTo(-44, -33, -44, -24)
    outline.bezierCurveTo(-44, 10, -28, 35, 0, 35)
  } else if (shape === 'drop') {
    outline.moveTo(-10, 44)
    outline.bezierCurveTo(0, 47, 39, 13, 39, -4)
    outline.bezierCurveTo(39, -26, 22, -41, 0, -41)
    outline.bezierCurveTo(-22, -41, -40, -26, -40, -4)
    outline.bezierCurveTo(-40, 8, -22, 42, -10, 44)
  } else if (shape === 'heart') {
    outline.moveTo(0, 22)
    outline.bezierCurveTo(21, 54, 56, 26, 41, -3)
    outline.bezierCurveTo(34, -17, 7, -40, 0, -40)
    outline.bezierCurveTo(-7, -40, -34, -17, -41, -3)
    outline.bezierCurveTo(-56, 26, -21, 54, 0, 22)
  } else {
    outline.moveTo(0, 30)
    outline.bezierCurveTo(23, 56, 56, 23, 30, 0)
    outline.bezierCurveTo(56, -23, 23, -56, 0, -30)
    outline.bezierCurveTo(-23, -56, -56, -23, -30, 0)
    outline.bezierCurveTo(-56, 23, -23, 56, 0, 30)
  }
  const edge = outline.getSpacedPoints(64).reverse()
  const depth = shape === 'heart' ? 26 : shape === 'clover' ? 30 : 35
  return surface(64, 26, (i, t) => {
    const angle = Math.PI * t
    const radial = Math.sin(angle) ** 0.78
    // Relax each contour toward a circle on the cheeks, away from the rim.
    const round = Math.cos(angle) ** 2
    const p = edge[i],
      r = radial * (1 + round * (36 / p.length() - 1))
    return [p.x * r, p.y * r, depth * Math.cos(angle)]
  })
}

function surface(cols: number, rows: number, point: (i: number, t: number) => number[]) {
  const positions: number[] = [],
    indices: number[] = []
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i < cols; i++) {
      positions.push(...point(i, row / rows))
      if (row === 0) continue
      const a = (row - 1) * cols + i,
        b = (row - 1) * cols + ((i + 1) % cols)
      if (row > 1) indices.push(a, a + cols, b)
      if (row < rows) indices.push(b, a + cols, b + cols)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // All vertices at a pole share the same tangent plane.
  const normal = geo.getAttribute('normal')
  for (const row of [0, rows]) {
    const n = new T.Vector3()
    for (let i = 0; i < cols; i++) n.add(new T.Vector3().fromBufferAttribute(normal, row * cols + i))
    n.normalize()
    for (let i = 0; i < cols; i++) normal.setXYZ(row * cols + i, n.x, n.y, n.z)
  }
  return geo
}

function ghost() {
  const profile = new T.CatmullRomCurve3(
    [
      [0, 44],
      [18, 40],
      [29, 28],
      [34, 10],
      [38, -11],
      [45, -27],
      [42, -35],
      [30, -36],
      [0, -31],
    ].map(([r, y]) => new T.Vector3(r, y, 0)),
  )
  return surface(64, 28, (i, t) => {
    const { x: r, y } = profile.getPoint(t),
      a = (i * Math.PI) / 32
    const hem = Math.exp(-((t - 0.75) ** 2) * 50)
    return [Math.sin(a) * r, y + hem * (Math.cos(7 * a) * 5 - 2), Math.cos(a) * r * 0.84]
  })
}

export function bodyGeometry(shape: Shape) {
  return geometry(shape, () => {
    switch (shape) {
      case 'orb':
        return new T.SphereGeometry(40, 40, 28)
      case 'capsule':
        return new T.CapsuleGeometry(34, 18, 10, 32)
      case 'square':
        return new RoundedBoxGeometry(76, 76, 65, 6, 24)
      case 'ghost':
        return ghost()
      default:
        return loft(shape)
    }
  })
}
