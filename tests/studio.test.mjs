import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange, walk } from '../src/studio.ts'
import { blink, face, heading, penTip } from '../src/space/motion.ts'
import { createServer } from 'vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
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
  const bounds = { planning: [133, 88], library: [150, 116], focus: [115, 98], meeting: [155, 89] }
  for (const [width, height, top, bottom, nav, boxWidth] of viewports) {
    const layout = arrange({ width, height, top, bottom, nav, boxWidth })
    const gap = (width - boxWidth) / 2
    assert.ok(layout.library && layout.planning)
    assert.ok(Object.values(layout).filter((group) => group.route).length >= 2)
    for (const [id, station] of Object.entries(layout)) {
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
    if (Math.abs(point.x - last.x) < 1e-8) stops++
    else {
      directions.add(point.facing)
      assert.equal(Math.sign(heading(point)), Math.sign(point.x - last.x))
    }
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

test('the outer eye narrows as an agent turns and the gaze stays inside the face', () => {
  const center = face(0, 0, 1)
  const right = face(1, 1, 1)
  const left = face(-1, -1, 1)
  assert.ok(left.left < left.right && right.left > right.right)
  assert.ok(right.spread < center.spread && left.spread === right.spread)
  assert.equal(left.x, -right.x)
  assert.equal(left.y, -right.y)
  assert.deepEqual(face(300, 300, 3), right)
  assert.ok(blink(3.16, 0, false) < 1e-8)
  assert.equal(blink(3.16, 1, false), 1)
  assert.equal(blink(3.25, 0, false), 1)
})

test('the pen writes from the agent’s left and stays behind the pad during the return stroke', () => {
  // Intersect each tip position with the projected backing, away from the edges.
  const corners = [
    [-37, 14],
    [-3, 7],
    [13, 34],
    [-21, 41],
  ]
  let previous = penTip(0)
  for (let i = 1; i <= 384; i++) {
    const current = penTip(i / 60)
    for (const [j, [x, y]] of corners.entries()) {
      const [endX, endY] = corners[(j + 1) % 4]
      assert.ok((endX - x) * (current.y - y) > (endY - y) * (current.x - x))
    }
    assert.ok(Math.hypot(current.x - previous.x, current.y - previous.y) < 0.5)
    previous = current
  }
  assert.ok(penTip(1.9).x < penTip(0).x)
  assert.deepEqual(previous, penTip(0))
})

test('the SVG stage, sign-in portrait and logo have their own animatable parts', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    esbuild: { jsx: 'automatic' },
  })
  t.after(() => vite.close())
  const { stations, Portrait } = await vite.ssrLoadModule('/src/space/Stations.tsx')
  const { BrandMark } = await vite.ssrLoadModule('/src/components/BrandMark.tsx')
  for (const [width, height, top, bottom, nav, boxWidth] of viewports) {
    const layout = arrange({ width, height, top, bottom, nav, boxWidth })
    for (const id of Object.keys(layout)) assert.ok(stations[id], id)
  }
  const artwork = renderToStaticMarkup(Object.values(stations))
  assert.match(renderToStaticMarkup(stations.planning), /data-pencil=.*data-clipboard-back=/)
  assert.doesNotMatch(renderToStaticMarkup(stations.editor), /data-pencil=/)
  for (const [svg, count] of [
    [artwork, 11],
    [renderToStaticMarkup(Portrait()), 3],
  ]) {
    assert.equal(svg.match(/data-agent=/g).length, count)
    assert.equal(svg.match(/data-face=/g).length, count)
    assert.equal(svg.match(/data-eye=/g).length, count * 2)
  }
  const mark = readFileSync('public/assets/mark.svg', 'utf8')
  const layers = [...renderToStaticMarkup(BrandMark()).matchAll(/<use href="[^"]+#(\w+)"/g)].map(
    (m) => m[1],
  )
  assert.deepEqual(layers, ['back', 'middle', 'front'])
  for (const layer of layers) assert.ok(mark.includes('id="' + layer + '"'))
})
