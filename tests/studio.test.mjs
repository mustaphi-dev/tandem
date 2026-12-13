import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange, walk } from '../src/studio.ts'
import * as T from 'three'
import { buildWorkshop } from '../src/space/workshop.ts'
import { elevation } from '../src/space/solids.ts'
import { software } from '../src/space/software.ts'

// Cover the tablet, narrow-portrait and short-landscape breakpoints as
// well as the main desktop stage. Values are in CSS pixels.
const viewports = [
  [320, 568, 187, 368, 52, 288],
  [390, 834, 305, 513, 58, 358],
  [667, 375, 106, 269, 44, 400],
  [896, 414, 121, 293, 44, 496],
  [720, 540, 169, 360, 52, 496],
  [768, 1024, 367, 616, 79, 576],
  [800, 664, 209, 428, 66, 576],
  [1024, 768, 239, 498, 70, 576],
  [1363, 936, 306, 593, 76, 624],
  [1920, 1080, 372, 664, 81, 624],
  [2560, 1440, 545, 837, 86, 624],
]

test('workgroups fit around the title and prompt on phones, tablets and desktops', () => {
  const { scene } = buildWorkshop()
  const bounds = { planning: [133, 88], library: [150, 116], focus: [115, 98], meeting: [155, 89] }
  for (const [width, height, top, bottom, nav, boxWidth] of viewports) {
    const layout = arrange({ width, height, top, bottom, nav, boxWidth })
    const gap = (width - boxWidth) / 2
    assert.ok(layout.library && layout.planning)
    assert.ok(Object.values(layout).filter((group) => group.route).length >= 2)
    for (const [id, station] of Object.entries(layout)) {
      assert.ok(scene.getObjectByName(id)?.isGroup)
      const { x, y, scale, route } = station
      const [rx, ry] = route ? [46, 47] : bounds[id]
      const a = rx * scale,
        b = ry * scale
      const positions = route ? [route.from, route.to] : [{ x, y }]
      const left = Math.min(...positions.map((p) => p.x)) - a
      const right = Math.max(...positions.map((p) => p.x)) + a
      const margin = route ? scale * 12 : 0
      const high = Math.min(...positions.map((p) => p.y)) - b - margin
      const low = Math.max(...positions.map((p) => p.y)) + b + margin
      const message = `${width}x${height} ${id}`
      assert.ok(scale > 0 && left >= 0 && right <= width && high >= 0 && low <= height, message)
      assert.ok(left >= width - gap || right <= gap || high <= top || low >= bottom, message)
    }
  }
})

test('couriers change course and stop without jumping out of the lane', () => {
  const route = { from: { x: 0, y: 0 }, to: { x: 300, y: 60 }, start: 0.44, speed: 32 }
  const move = walk(route, 1)
  let last = move(0)
  const directions = new Set()
  let stops = 0
  for (let frame = 0; frame < 3600; frame++) {
    const point = move(1 / 30)
    assert.ok(point.x >= 0 && point.x <= 300)
    assert.ok(Math.abs(point.y - point.x * 0.2) <= 12.01)
    assert.ok(Math.hypot(last.x - point.x, last.y - point.y) < 2)
    if (point.x === last.x) stops++
    else directions.add(point.facing)
    last = point
  }
  assert.equal(directions.size, 2)
  assert.ok(stops > 30)
})

test('a still frame does not advance any worker', () => {
  const route = { from: { x: 15, y: 20 }, to: { x: 220, y: 60 }, start: 0.6, speed: 30 }
  const move = walk(route, 0.9)
  move(0.04)
  const still = move(0)
  assert.deepEqual(move(0), still)
})

test('each step has one stationary foot, including on steep phone routes', () => {
  for (const [x, y] of [
    [300, 0],
    [148, 188],
    [51, -290],
  ]) {
    const move = walk({ from: { x: 0, y: 0 }, to: { x, y }, start: 0.33, speed: 32 }, 0.86)
    let prev = move(0)
    const stepped = new Set()
    for (let frame = 0; frame < 1800; frame++) {
      const point = move(1 / 30)
      const planted = point.feet.findIndex((foot) => foot.lift === 0)
      assert.ok(planted >= 0)
      const fixed = point.feet[planted]
      if (prev.facing === point.facing && prev.feet[planted].lift === 0) {
        for (const axis of ['x', 'y']) {
          const currentContact = point[axis] + fixed[axis]
          const previousContact = prev[axis] + prev.feet[planted][axis]
          assert.ok(Math.abs(currentContact - previousContact) < 1e-6, 'planted foot slipped')
        }
      }
      point.feet.forEach((foot, i) => {
        if (foot.lift > 0) stepped.add(i)
        assert.ok(foot.lift >= 0 && foot.lift <= 1)
        assert.ok(Math.abs(foot.y) < 7, 'step too high for the body')
      })
      if (point.x === prev.x && point.yaw === prev.yaw) {
        assert.ok(point.feet.every((foot) => foot.lift === 0 && foot.pitch === 0))
      }
      prev = point
    }
    assert.equal(stepped.size, 2)
  }
})

test('twelve articulated agents have solid bodies and outward facing eyes', () => {
  const { scene } = buildWorkshop()
  assert.ok(scene instanceof T.Scene)
  const figures = scene
    .getObjectsByProperty('type', 'Group')
    .filter((g) => g.name.startsWith('Agent · '))
  assert.equal(figures.length, 12)
  for (const figure of figures) {
    const shape = figure.name.split(' · ')[1]
    const body = figure.getObjectByName(shape)
    assert.ok(body instanceof T.Mesh)
    body.geometry.computeBoundingBox()
    const size = body.geometry.boundingBox.getSize(new T.Vector3())
    assert.ok(Math.min(size.x, size.y, size.z) > 40, shape)
    const feet = figure.getObjectsByProperty('name', 'Foot')
    assert.equal(feet.length, shape === 'ghost' ? 0 : 2)
    const eyes = figure.getObjectsByProperty('name', 'Eye')
    assert.equal(eyes.length, 2)
    assert.ok(
      eyes.every((eye) => eye.position.z > 12),
      shape,
    )
  }
  for (const foot of scene.getObjectByName('library').getObjectsByProperty('name', 'Foot')) {
    assert.ok(foot.position.y < 0 && foot.position.z > 20)
  }
})

test('a planted 3D foot stays still on the ground as the courier advances', () => {
  const { scene, layout } = buildWorkshop()
  const plan = arrange({ width: 1363, height: 936, top: 306, bottom: 593, nav: 76, boxWidth: 624 })
  const tick = layout(plan, 1363, 936)
  const courier = scene.getObjectByName('courier')
  const feet = courier.getObjectsByProperty('name', 'Foot')
  const sample = () => feet.map((leg) => leg.getWorldPosition(new T.Vector3()))
  tick(0, 0, null)
  let last = sample()
  let moving = 0,
    contacts = 0
  for (let i = 1; i <= 270; i++) {
    tick(i / 30, 1 / 30, null)
    const now = sample()
    if (last.every((v, n) => v.distanceTo(now[n]) < 1e-5)) continue
    moving++
    // A sampled frame may straddle the instant support changes sides.
    const stance = last.findIndex((v, n) => Math.abs(v.y - now[n].y) < 1e-7)
    if (stance !== -1) {
      contacts++
      assert.ok(last[stance].distanceTo(now[stance]) < 1e-5)
    }
    last = now
  }
  assert.ok(moving > 60)
  assert.ok(contacts > moving * 0.6)
})

test('without WebGL the same Three.js meshes render, animate and keep the middle clear', () => {
  const { scene, layout } = buildWorkshop()
  const w = 720,
    h = 540
  const camera = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 50000)
  camera.position.set(0, 20000 * Math.sin(elevation), 20000 * Math.cos(elevation))
  camera.lookAt(0, 0, 0)
  const tick = layout(
    arrange({ width: w, height: h, top: 169, bottom: 360, nav: 52, boxWidth: 496 }),
    w,
    h,
  )
  let pixels
  const ctx = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (image) => {
      pixels = image.data
    },
  }
  const canvas = { getContext: () => ctx }
  const engine = software(canvas, scene, camera)
  engine.resize(w, h)
  tick(0, 0, null)
  engine.render()
  const first = pixels.slice()
  let colored = 0
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const i = 4 * (y * canvas.width + x)
      if (pixels[i] < 170 || pixels[i + 1] < 170 || pixels[i + 2] < 170) {
        colored++
        assert.ok(x < 224 || x > 1216 || y < 338 || y > 720)
      }
    }
  assert.ok(colored > 5000)
  tick(0.33, 0.33, null)
  engine.render()
  assert.ok(!first.every((value, i) => pixels[i] === value))
})

test('the blue agent, folder and shoes follow the ground path in both directions', (t) => {
  let seed = 19334
  t.mock.method(Math, 'random', () => (seed = (seed * 16807) % 2147483647) / 2147483647)
  const { scene, layout } = buildWorkshop()
  const plan = arrange({ width: 1363, height: 936, top: 306, bottom: 593, nav: 76, boxWidth: 624 })
  const tick = layout({ reader: plan.reader }, 1363, 936)
  const reader = scene.getObjectByName('reader')
  const body = reader.getObjectByName('orb')
  const file = reader.getObjectByName('Folder')
  const feet = reader.getObjectsByProperty('name', 'Foot')
  tick(0, 0, null)
  const position = reader.position.clone()
  const direction = new T.Vector3(),
    forward = new T.Vector3()
  const directions = new Set()
  const previous = body.getWorldDirection(new T.Vector3())
  let pivotFrames = 0
  for (let frame = 1; frame <= 3600; frame++) {
    tick(frame / 30, 1 / 30, { x: reader.position.x + 780, y: 438 })
    direction.subVectors(reader.position, position)
    position.copy(reader.position)
    const angle = previous.angleTo(body.getWorldDirection(forward))
    assert.ok(angle < 0.21, 'unanimated turn')
    previous.copy(forward)
    if (direction.lengthSq() < 1e-8) {
      if (angle > 0.02) pivotFrames++
      continue
    }
    direction.normalize()
    directions.add(Math.sign(direction.z))
    assert.ok(body.getWorldDirection(forward).dot(direction) > 0.99, 'head turned away from path')
    assert.ok(file.getWorldDirection(forward).dot(direction) > 0.97, 'folder facing wrong way')
    for (const foot of feet)
      assert.ok(foot.getWorldDirection(forward).dot(direction) > 0.8, 'shoe facing wrong way')
  }
  assert.equal(directions.size, 2)
  assert.ok(pivotFrames > 30, 'agent turns before resuming movement')
})

test('the studio shares detailed material captures and sculpt shading at browser resolution', () => {
  const { scene } = buildWorkshop()
  const courier = scene.getObjectByName('reader')
  const body = courier.getObjectByName('orb')
  const eye = courier.getObjectByName('Eye')
  assert.ok(body.material instanceof T.MeshMatcapMaterial)
  assert.ok(body.material.vertexColors)
  const map = body.material.matcap
  assert.equal(map.colorSpace, T.SRGBColorSpace)
  assert.ok(map.image.width >= 128)
  assert.notEqual(eye.material.matcap, map)
  assert.ok(body.geometry.attributes.color.array.some((v) => v < 0.64))
  assert.ok(scene.getObjectByName('meeting').getObjectByName('square').material === body.material)
})
