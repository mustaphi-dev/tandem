import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange, walk } from '../src/studio.ts'
import { companions } from '../src/companions.js'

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
      assert.ok(companions.includes(`data-station="${id}"`))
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

test('a still frame does not advance any worker or leave broken paint references', () => {
  const route = { from: { x: 15, y: 20 }, to: { x: 220, y: 60 }, start: 0.6, speed: 30 }
  const move = walk(route, 0.9)
  move(0.04)
  const still = move(0)
  assert.deepEqual(move(0), still)
  for (const [, id] of companions.matchAll(/url\(#(studio-[\w-]+)\)/g)) {
    assert.ok(companions.includes(`id="${id}"`), id)
  }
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
      if (point.x === prev.x) {
        assert.ok(point.feet.every((foot) => foot.lift === 0 && foot.pitch === 0))
      }
      prev = point
    }
    assert.equal(stepped.size, 2)
  }
})

test('the two seated figures have dangling feet and ghosts hover without legs', () => {
  assert.equal(companions.match(/data-pose="sit"/g).length, 2)
  assert.equal(companions.match(/data-shape="ghost" data-pose="float"/g).length, 2)
  const actors = companions.split('<g data-actor=').slice(1)
  for (const actor of actors) {
    const pose = actor.match(/data-pose="([^"]+)"/)[1]
    const legs = pose === 'sit' || pose === 'stand' ? 2 : 0
    assert.equal(actor.match(/data-shin/g)?.length ?? 0, legs)
    assert.equal(actor.match(/data-foot/g)?.length ?? 0, legs)
    assert.equal(actor.match(/data-contact/g)?.length ?? 0, pose === 'stand' ? 2 : 0)
  }
})
