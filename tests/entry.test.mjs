import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { keepIdea, takeIdea } from '../src/idea.ts'
import { buildGreeting, frameGreeting } from '../src/space/greeting.ts'
import { sinPitch, elevation } from '../src/studio.ts'
import { readCommand } from '../src/workspace.js'

function memory() {
  const items = new Map()
  return {
    setItem: (key, value) => items.set(key, value),
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => items.delete(key),
  }
}

test('a landing idea survives authentication once, keeping the mode and per-message overrides', () => {
  const storage = memory()
  const text = '/critique A group travel planner'
  keepIdea(storage, text, 'Handoff')
  const draft = takeIdea(storage)
  assert.deepEqual(draft, { text, mode: 'Handoff' })
  assert.equal(readCommand(draft.text, draft.mode).mode, 'Critique')
  assert.equal(takeIdea(storage), null)
  keepIdea(storage, '', 'Parallel')
  assert.deepEqual(takeIdea(storage), { text: '', mode: 'Parallel' })
})

test('old prompts use account defaults and stale collaboration modes never reach the runner', () => {
  const storage = memory()
  storage.setItem('tandem.pending', 'previous idea')
  assert.deepEqual(takeIdea(storage), { text: 'previous idea', mode: undefined })
  keepIdea(storage, 'next', 'Parallel')
  storage.setItem('tandem.pendingMode', 'unknown')
  assert.deepEqual(takeIdea(storage), { text: 'next', mode: undefined })
  assert.equal(storage.getItem('tandem.pendingMode'), null)
})

test('the portrait closes all six eyes for a password and opens them when the form is idle', () => {
  const { scene, pose } = buildGreeting()
  const eyes = scene.getObjectsByProperty('name', 'Eye')
  assert.equal(eyes.length, 6)
  for (const privacy of [false, true, false]) {
    pose(4, 0, privacy)
    for (const eye of eyes) assert.equal(eye.scale.y, privacy ? 0.115 : 1)
  }
})

test('the sign-in portrait keeps the headphones, feet and props in frame at phone and desktop sizes', () => {
  const { scene, pose } = buildGreeting()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 50000)
  camera.position.set(0, 20000 * sinPitch, 20000 * Math.cos(elevation))
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  for (const [width, height] of [
    [149, 122],
    [235, 193],
    [570, 468],
    [500, 265],
  ]) {
    Object.assign(camera, frameGreeting(width, height))
    camera.updateProjectionMatrix()
    for (const time of [0, 0.7, 1.4, 2.1, 3, 4]) {
      pose(time, 1 / 30, false)
      scene.updateMatrixWorld()
      const projection = new T.Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      )
      scene.traverse((part) => {
        if (!part.isMesh || part.material.transparent) return
        const m = new T.Matrix4().multiplyMatrices(projection, part.matrixWorld)
        const positions = part.geometry.attributes.position
        const v = new T.Vector3()
        for (let i = 0; i < positions.count; i++) {
          v.fromBufferAttribute(positions, i).applyMatrix4(m)
          if (!(Math.abs(v.x) < 0.99 && Math.abs(v.y) < 0.99))
            assert.fail('cropped ' + part.name + ' at ' + width + 'x' + height)
        }
      })
    }
  }
})
