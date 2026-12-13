import * as T from 'three'
import type { Point, WalkFrame } from '../studio.ts'
import {
  ball,
  box,
  bodyGeometry,
  cylinder,
  group,
  mesh,
  paint as p,
  shade,
  sinPitch,
  type Shape,
} from './solids.ts'
import { clipboard, folder, headphones, laptop, notebook } from './props.ts'

type Task = 'point' | 'read' | 'type' | 'check' | 'carry' | 'meet' | 'wave'
export type Pose = (
  time: number,
  dt: number,
  pointer: Point | null,
  scale: number,
  walk?: WalkFrame,
) => void
const up = new T.Vector3(0, 1, 0)

function limb(parent: T.Group, color: number, width: number) {
  const shaft = cylinder(parent, color, width, 1, 0, 0, 0)
  const delta = new T.Vector3()
  return (a: T.Vector3, b: T.Vector3) => {
    delta.subVectors(b, a)
    shaft.position.lerpVectors(a, b, 0.5)
    shaft.scale.y = delta.length()
    shaft.quaternion.setFromUnitVectors(up, delta.normalize())
  }
}

function leg(root: T.Group, color: number, side: number, seated: boolean) {
  const hip = new T.Vector3(side * 15, 0, 1),
    knee = new T.Vector3()
  const thigh = limb(root, color, 5.6)
  const shin = limb(root, color, 5.1)
  const joint = ball(root, color, 5.6, 5.6, 5.6, 0, 0, 0)
  const foot = group(root)
  foot.name = 'Foot'
  ball(foot, color, 9.5, 7.5, 12, 0, 0, 2)
  const contact = seated ? null : shade(root, 0, 0, 0, 18, 18, 0.39)
  return (time: number, height: number, yaw: number, scale: number, trip?: WalkFrame) => {
    const step = trip?.feet[side === -1 ? 0 : 1]
    const lift = step?.lift ?? 0
    hip.y = height - 19
    if (seated) {
      // The knee reaches past the cube edge and the foot swings from it.
      const kick = 0.26 + side * 0.32 * Math.sin(time * 2.25)
      knee.set(side * 16, 3, 30)
      foot.position.set(side * 17, 3 - 21 * Math.cos(kick), 30 + 21 * Math.sin(kick))
      foot.rotation.x = -kick * 0.6
    } else {
      // Undo the ground projection so the sole holds its world position
      // while the torso advances along a diagonal path in screen space.
      const x = side * 16 + (step?.x ?? 0) / scale
      const z = (step?.y ?? 0) / (sinPitch * scale)
      foot.position.set(x, 7.5 + lift * 6, z)
      foot.rotation.set(((step?.pitch ?? 0) * Math.PI) / 180, yaw + side * 0.09, 0, 'YXZ')
      knee.lerpVectors(hip, foot.position, 0.48)
      knee.z += 3 + lift * 4
      contact!.position.set(x, 0.2, z + 2)
      contact!.material.opacity = 0.42 - lift * 0.34
    }
    joint.position.copy(knee)
    thigh(hip, knee)
    shin(knee, foot.position)
  }
}

function hands(parent: T.Group, c: number, task: Task) {
  const prop =
    task === 'check'
      ? clipboard(parent)
      : task === 'read'
        ? notebook(parent)
        : task === 'carry'
          ? folder(parent)
          : null
  const hands = [-1, 1].map((side) => {
    const palm = ball(parent, c, 7.4, 9, 7.8, 0, 0, 0)
    const arm = limb(parent, c, 5.6)
    const shoulder = new T.Vector3(side * 25, -3, 12)
    const pen = (task === 'point' && side === 1) || (task === 'check' && side === -1)
    if (pen) {
      const stylus = group(palm, 0, 0.18, 0)
      stylus.scale.set(1 / 7.4, 1 / 9, 1 / 7.8)
      stylus.rotation.z = task === 'point' ? -0.13 : 0.84
      cylinder(stylus, p.ink, 2, 26, 0, 2, 0)
      cylinder(stylus, p.purple, 2.1, 5, 0, 15, 0)
    }
    return { side, palm, shoulder, arm }
  })
  return (t: number) => {
    const active = Math.max(0, Math.sin(1.14 * t))
    if (prop) {
      prop.position.y = (task === 'check' ? -15 : -16) + active * 2.5
      prop.rotation.z = (task === 'check' ? -0.19 : task === 'carry' ? 0.12 : 0) + 0.04 * Math.sin(t * 2)
    }
    for (const { side, palm, shoulder, arm } of hands) {
      const right = side === 1
      palm.rotation.z = side * 0.38
      const pos = palm.position
      switch (task) {
        case 'type':
          pos.set(side * 19, -21 + Math.sin(t * 14) * active * side * 4, 33)
          break
        case 'read':
          pos.set(side * 26, -13 + active * 2.5, 39)
          break
        case 'carry':
          pos.set(right ? 30 : -14, right ? -15 : -18, 44)
          break
        case 'check':
          if (right) pos.set(29, -16, 39)
          else pos.set(2 + active * Math.sin(t * 6) * 4, -18 + Math.cos(t * 3) * 3, 43)
          break
        default: {
          const raised = task === 'wave' ? !right : task === 'point' ? right : true
          if (raised) {
            const lift = active * (0.7 + 0.3 * Math.sin(t * 6))
            pos.set(
              side * (40 + lift * 3),
              task === 'point' ? 8 + lift * 17 : 1 + lift * 15,
              task === 'meet' ? 23 : 15,
            )
          } else pos.set(side * 33, -8, 13)
        }
      }
      arm(shoulder, pos)
    }
  }
}

export function agent(
  parent: T.Group,
  shape: Shape,
  color: number,
  task: Task,
  x: number,
  y: number,
  z: number,
  size: number,
  yaw: number,
  direction = 0,
) {
  const root = group(parent, x, y, z)
  root.scale.setScalar(size)
  root.name = 'Agent · ' + shape
  const ghost = shape === 'ghost',
    seated = task === 'read' || task === 'type'
  const torso = group(root)
  const head = group(torso)
  const body = mesh(head, bodyGeometry(shape), color)
  body.name = shape
  const eyes = [-1, 1].map((side) => {
    // Position the eyes on the actual sculpt so the eyelids follow even a
    // tapered cheek. Rotate the whole head when looking at a coworker.
    const ray = new T.Raycaster(
      new T.Vector3(side * 10, shape === 'bun' ? 13 : 16, 80),
      new T.Vector3(0, 0, -1),
    )
    const hit = ray.intersectObject(body)[0]
    const eye = mesh(head, new T.CapsuleGeometry(4.45, 9.8, 5, 12), p.ink)
    eye.name = 'Eye'
    eye.position.copy(hit.point)
    eye.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), hit.normal!.normalize())
    eye.scale.z = 0.61
    return eye
  })
  const legs = ghost ? [] : [leg(root, color, -1, seated), leg(root, color, 1, seated)]
  const moveHands = hands(torso, color, task)
  const contact = shade(root, 0, 0, 0, seated ? 51 : 58, seated ? 45 : 39, seated ? 0.41 : 0.24)
  if (ghost && seated) headphones(head)
  if (task === 'type') laptop(root, 1, 6, 39, 0.04)
  const phase = Math.random() * 6.28,
    tempo = 0.87 + Math.random() * 0.26
  let blink = 0.7 + Math.random() * 4,
    heading = yaw,
    gazeX = 0,
    gazeY = 0
  const home = seated ? (shape === 'bun' ? 34 : 39) : shape === 'bun' ? 51 : 56
  const update: Pose = (time, dt, pointer, scale, walk) => {
    const t = time * tempo + phase
    const step = ghost ? 0 : (walk?.stride ?? 0)
    const facing = walk ? walk.facing * 0.55 : yaw
    heading = dt === 0 ? facing : T.MathUtils.damp(heading, facing, 6, dt)
    const hover = ghost && !seated ? 6 + Math.sin(t * 2.2) * 4 : 0
    const height = home + hover + Math.sin(t * 2.42) * 0.95 + Math.abs(step) * 2.5
    torso.position.set(step * 1.35, height, 0)
    torso.rotation.set(0, heading, 0.027 * Math.sin(t * 2) + step * 0.048, 'YXZ')
    contact.material.opacity = seated ? 0.43 : 0.25 - hover * 0.009
    const px = (pointer?.x ?? x) - x,
      py = pointer?.y ?? 0
    const near = pointer ? Math.max(0, 1 - Math.hypot(px, py) / 250) : 0
    gazeX = T.MathUtils.damp(gazeX, near * px * 0.0035, 7, dt)
    gazeY = T.MathUtils.damp(gazeY, near * py * 0.002, 7, dt)
    head.rotation.y = gazeX + 0.075 * Math.sin(t * 1.43) + direction * 0.08
    head.rotation.x =
      gazeY + 0.05 * Math.sin(t * 2.4) + (task === 'point' ? -0.15 : task === 'meet' ? -0.06 : 0.012)
    if (time > blink + 0.16) blink = time + 2 + Math.random() * 4
    const open = time > blink ? Math.max(0.065, Math.abs(time - blink - 0.08) / 0.08) : 1
    for (const eye of eyes) eye.scale.y = open
    for (const pose of legs) pose(t, height, heading, scale * size, walk)
    moveHands(t)
  }
  update(0, 0, null, 1)
  return update
}
