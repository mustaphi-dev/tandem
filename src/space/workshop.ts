import * as T from 'three'
import { agent, type Pose } from './agents.ts'
import { paint as c, group, lightStage, shade, sinPitch } from './solids.ts'
import { board, books, mug, plant, plinth, table } from './props.ts'
import { walk, type Layout, type Point } from '../studio.ts'

export function buildWorkshop() {
  const scene = new T.Scene()
  lightStage(scene)
  const stations = new Map<string, { root: T.Group; poses: Pose[]; floor: number }>()
  const station = (name: string, floor: number, setup: (root: T.Group) => Pose[]) => {
    const root = group(scene)
    root.name = name
    stations.set(name, { root, poses: setup(root), floor })
  }
  station('planning', 65, (root) => {
    board(root)
    return [
      agent(root, 'bun', c.butter, 'point', -92, 0, 41, 0.92, 0.54, 1),
      agent(root, 'clover', c.jade, 'check', 91, 0, 0, 0.83, -0.37, -1),
    ]
  })
  station('focus', 69, (root) => {
    const seat = plinth(root, 0, 0, 115, 77, -0.48, c.white)
    mug(seat, 40, 77, 19)
    books(root, -83, 36)
    plant(root, 85, 19)
    return [agent(seat, 'ghost', c.porcelain, 'type', -6, 77, -3, 1.05, 0)]
  })
  station('library', 79, (root) => {
    const tall = plinth(root, -58, -12, 118, 100, 0.33, 0xdacfff)
    const low = plinth(root, 68, 28, 97, 68, -0.32, c.white)
    mug(tall, -43, 100, 3)
    plant(root, -128, 67)
    books(root, -12, 108)
    return [
      agent(tall, 'orb', c.purple, 'type', 0, 100, 37, 1.06, 0),
      agent(low, 'bun', c.peach, 'read', 0, 68, 30, 0.98, 0.05),
    ]
  })
  station('meeting', 64, (root) => {
    table(root)
    shade(root, 34, 0, -64, 86, 64, 0.13)
    return [
      agent(root, 'square', c.blue, 'meet', -49, 11, -62, 0.96, 0.38, 1),
      agent(root, 'capsule', c.green, 'meet', 41, 10, -63, 0.88, -0.4, -1),
      agent(root, 'heart', c.pink, 'wave', 115, 0, 73, 0.89, -0.37, -1),
    ]
  })
  station('courier', 43, (g) => [agent(g, 'drop', c.peach, 'carry', 0, 0, 0, 0.86, -0.47)])
  station('editor', 47, (g) => [agent(g, 'ghost', c.porcelain, 'check', 0, 0, 0, 0.86, 0.43)])
  station('reader', 42, (g) => [agent(g, 'orb', c.blue, 'carry', 0, 0, 0, 0.8, 0.47)])
  station('reviewer', 45, (g) => [agent(g, 'clover', c.pink, 'check', 0, 0, 0, 0.9, -0.47)])

  function layout(plan: Layout, width: number, height: number) {
    const actions: Array<(t: number, dt: number, pointer: Point | null) => void> = []
    for (const [id, { root, poses, floor }] of stations) {
      const pos = plan[id]
      root.visible = !!pos
      if (!pos) continue
      const { scale, route } = pos
      root.scale.setScalar(scale)
      const travel = route && walk(route, scale)
      actions.push((t, dt, pointer) => {
        const frame = travel?.(dt)
        // A small parallax turn reveals the depth of the furniture, while
        // walkers stay locked to their projected routes.
        if (!travel) {
          const target = pointer ? Math.max(-1, Math.min(1, (pointer.x / width - 0.5) * 2)) * 0.085 : 0
          root.rotation.y = T.MathUtils.damp(root.rotation.y, target, 4, dt)
        }
        const point = frame ?? pos
        root.position.set(point.x - width / 2, 0, (point.y - height / 2 + floor * scale) / sinPitch)
        const relative = pointer
          ? { x: (pointer.x - point.x) / scale, y: (pointer.y - point.y) / scale }
          : null
        for (const pose of poses) pose(t, dt, relative, scale, frame)
      })
    }
    return (t: number, dt: number, pointer: Point | null) => {
      for (const pose of actions) pose(t, dt, pointer)
    }
  }
  return { scene, layout }
}
