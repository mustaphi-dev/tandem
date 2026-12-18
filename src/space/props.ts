import * as T from 'three'
import { ball, box, cylinder, group, hoop, mesh, paint as p, shade } from './solids.ts'

// A miniature of assets/mark.svg. Use geometry so the software renderer
// and WebGL both show the decal without loading a texture.
function laptopMark(lid: T.Object3D) {
  const mark = group(lid, 0, 17, 1.6)
  mark.scale.set(0.44, 0.44, 1)
  const colors = [0xb29aff, 0x8963fa, 0x6138ed]
  for (const [i, color] of colors.entries()) {
    const x = -16 + 5 * i
    const y = 16.5 - 4 * i
    const layer = new T.Shape()
    layer.moveTo(x, y - 12)
    layer.bezierCurveTo(x + 1.8, y - 5, x + 7.2, y, x + 14.2, y)
    layer.bezierCurveTo(x + 21.2, y, x + 25.6, y - 5.4, x + 24, y - 12)
    layer.lineTo(x + 21.6, -13.4)
    layer.quadraticCurveTo(x + 20.85, -16.5, x + 17.6, -16.5)
    layer.lineTo(x - 0.6, -16.5)
    layer.quadraticCurveTo(x - 4.1, -16.5, x - 3.4, -13)
    layer.closePath()
    mesh(mark, new T.ShapeGeometry(layer, 6), color, 0, 0, i * 0.08)
  }
  for (const x of [3.25, 11.25]) {
    ball(mark, p.paper, 1.95, 3.7, 0.12, x, -4.5, 0.33).rotation.z = -0.12
  }
}

export function laptop(parent: T.Object3D, x: number, y: number, z: number, yaw = 0) {
  const desk = group(parent, x, y, z, yaw)
  shade(desk, 0, 0, 0, 48, 32, 0.3)
  box(desk, p.silver, 56, 3, 33, 0, 1.5, 0, 1.45)
  box(desk, 0x777588, 49, 0.6, 12, 0, 3, 4)
  box(desk, 0xaaaabe, 15, 0.5, 7, 0, 3, -8)
  const lid = group(desk, 0, 2, 15)
  lid.rotation.x = 0.21
  box(lid, 0xb7b9cd, 56, 35, 3, 0, 17, 0, 1.47)
  box(lid, p.ink, 52, 31, 0.6, 0, 17, -1.5)
  laptopMark(lid)
  return desk
}

export function notebook(parent: T.Object3D) {
  const book = group(parent, 0, -14, 41)
  book.rotation.x = -0.14
  for (const side of [-1, 1]) {
    const leaf = group(book, side * 14, 0, -4, side * 0.29)
    box(leaf, 0x6345db, 30, 28, 4, 0, 0, 0, 1.8)
    box(leaf, p.paper, 28, 28, 3, 0, 1, -1.5, 1.1)
    box(leaf, 0x8063fa, 14, 2, 0.7, 1, 5, 2)
  }
  return book
}

export function folder(parent: T.Object3D) {
  const file = group(parent, 3, -13, 42)
  file.name = 'Folder'
  file.rotation.set(-0.12, 0.04, 0.12)
  box(file, 0xe2851c, 50, 29, 2.4, 0, 0, -3, 1.1)
  box(file, 0xe2851c, 17, 8, 2.4, -15, 15, -3, 1.15)
  box(file, 0xffd277, 10, 1.6, 0.5, -15, 17, -1.65, 0.2)
  // Staggered pages, a folded spine and a rolled front lip.
  box(file, 0xe9e6fb, 45, 29, 1.6, -1, 1, -1, 0.68).rotation.z = 0.1
  box(file, p.paper, 45, 28, 1.6, 0.5, 0, 0.9, 0.6).rotation.z = -0.027
  box(file, 0xf49c22, 50, 4.5, 8.8, 0, -13, 0, 2)
  const cover = group(file, 0, -2.5, 3.6)
  cover.rotation.x = 0.038
  box(cover, 0xffb723, 50, 25, 2.5, 0, 0, 0, 1.1)
  box(cover, 0xffcf54, 48, 1.25, 1.3, 0, 11.8, 0.91, 0.6)
  box(cover, 0xfff3d8, 14, 5.2, 0.75, -8, 4, 1.5, 0.35)
  box(cover, 0xe7a547, 9, 1.18, 0.45, -9, 4, 1.95)
  for (const side of [-1, 1]) {
    const contact = shade(cover, side * 21, 0.7, 1.3, 10, 17, 0.32)
    contact.rotation.x = 0
  }
  return file
}

export function clipboard(parent: T.Object3D) {
  const pad = group(parent, 14, -11, 38, 0.12)
  pad.rotation.z = -0.19
  box(pad, 0x7954d9, 29, 36, 3, 0, 0, 0, 1.25)
  box(pad, p.paper, 24, 31, 1, 0, 0, 1.8)
  box(pad, p.slate, 11, 5, 2, 0, 16, 2.5, 0.8)
  for (let i = 0; i < 4; i++) {
    box(pad, i === 3 ? p.silver : p.jade, 3, 3, 1, -8, 8 - i * 6, 2.4, 0.3)
    box(pad, p.silver, 11, 1.6, 0.8, 2, 8 - i * 6, 2.45)
  }
  return pad
}

export function headphones(parent: T.Object3D) {
  const band = group(parent, 0, 1, 2)
  hoop(band, p.ink, 43, 3.3, 0, 0, 0, Math.PI).scale.y = 1.14
  for (const side of [-1, 1]) {
    ball(band, p.ink, 9.5, 16, 15, side * 39, 0, 0)
    cylinder(band, 0x766d96, 13, 5, side * 45, 0, 0).rotation.z = Math.PI / 2
    ball(band, 0x353047, 3, 11, 11, side * 48, 0, 0)
  }
}

export function mug(parent: T.Object3D, x: number, y: number, z: number) {
  const cup = group(parent, x, y, z, 0.29)
  shade(cup, 2, 0, 2, 18, 17, 0.36)
  cylinder(cup, 0xfdfbff, 10, 19, 0, 9.5, 0, 8)
  cylinder(cup, 0xa86839, 8.7, 0.6, 0, 19, 0)
  cylinder(cup, 0x613722, 7.6, 0.5, 0, 19.16, 0)
  hoop(cup, p.paper, 9.47, 0.78, 0, 19, 0).rotation.x = Math.PI / 2
  hoop(cup, p.paper, 6.2, 1.8, 10, 10, 0)
}

export function books(parent: T.Object3D, x: number, z: number) {
  const stack = group(parent, x, 0, z)
  shade(stack, 1, 0, 0, 43, 34)
  for (const [i, c] of [p.purple, p.butter, p.silver].entries()) {
    const book = group(stack, 0, i * 7 + 3.5, 0, i === 1 ? -0.12 : 0.19)
    box(book, c, 43, 7, 28, 0, 0, 0, 1.5)
    box(book, p.paper, 41, 4.6, 28.2, 1, 0, 0, 1)
  }
}

export function plant(parent: T.Object3D, x: number, z: number) {
  const pot = group(parent, x, 0, z)
  shade(pot, 0, 0, 0, 34, 27, 0.28)
  cylinder(pot, p.white, 16, 23, 0, 11.5, 0, 12)
  cylinder(pot, 0x665e67, 14, 0.8, 0, 23, 0)
  for (let i = 0; i < 10; i++) {
    const leaf = group(pot, 0, 22, 0, i * 2.4)
    leaf.rotation.order = 'YXZ'
    leaf.rotation.x = i * 0.116
    ball(leaf, [0x4bb583, 0x85d29b, 0x51c597][i % 3], 7, 22 - i * 0.87, 4, 0, 16, 4)
  }
}

export function plinth(
  parent: T.Object3D,
  x: number,
  z: number,
  width: number,
  height: number,
  yaw: number,
  color: number,
) {
  const cube = group(parent, x, 0, z, yaw)
  shade(cube, 9, 0, -2, width * 1.23, width * 1.12, 0.32)
  shade(cube, 0, 0, 0, width * 0.92, width * 0.87, 0.39)
  box(cube, color, width, height, width, 0, height / 2, 0, 6)
  shade(cube, 4, height, 6, width * 0.59, width * 0.53, 0.25)
  return cube
}

export function board(parent: T.Object3D) {
  const stand = group(parent, 0, 0, -35, 0.32)
  shade(stand, 0, 0, 0, 129, 42, 0.13)
  for (const side of [-1, 1]) {
    cylinder(stand, p.silver, 3.4, 61, side * 62, 31, 0)
    box(stand, 0xb8bccf, 11, 5, 46, side * 62, 3, 0, 2.4)
    shade(stand, side * 62, 0, 0, 17, 39, 0.32)
  }
  const frame = group(stand, 0, 88, 0)
  box(frame, 0xc4c6da, 167, 109, 9, 0, 0, 0, 4.3)
  box(frame, 0xf9f9ff, 158, 100, 3, 0, 0, 4, 1)
  box(frame, p.silver, 151, 4, 14, 0, -51, 9, 1.6)
  box(frame, p.ink, 21, 3, 3, -23, -47, 11, 1)
  box(frame, p.purple, 7, 3.2, 3.2, -15, -47, 11, 1)
  const colors = [0xffce55, 0x9772ff, 0x66acff, 0x54dcb3, 0xff77a6, 0xffb640]
  for (const [i, c] of colors.entries()) {
    const note = group(frame, ((i % 3) - 1) * 48, i < 3 ? 22 : -16, 6.5)
    note.rotation.z = [0.09, -0.04, -0.12, 0.04, 0.1, -0.11][i]
    box(note, c, 23, 22, 1.4, 0, 0, 0, 0.5)
    for (let j = 0; j < 2; j++)
      box(note, new T.Color(c).multiplyScalar(0.65).getHex(), 14 - j * 4, 1.4, 0.5, -j * 2, 3 - j * 4, 1)
  }
  for (const [x, y, angle] of [
    [-24, 22, 0],
    [24, 22, 0],
    [48, 3, -Math.PI / 2],
    [24, -16, Math.PI],
    [-24, -16, Math.PI],
  ]) {
    const arrow = group(frame, x, y, 6)
    arrow.rotation.z = angle
    box(arrow, p.slate, 14, 1.5, 0.8, 0, 0, 0)
    for (const d of [-1, 1]) box(arrow, p.slate, 6, 1.6, 0.8, 5, d * 1.9, 0).rotation.z = -d * 0.76
  }
}

export function table(parent: T.Object3D) {
  const desk = group(parent, 0, 0, 27, -0.085)
  shade(desk, 0, 0, 0, 152, 96, 0.25)
  for (const side of [-1, 1]) {
    cylinder(desk, p.silver, 8, 51, side * 70, 25, 0, 6)
    shade(desk, side * 70, 0, 0, 23, 25, 0.31)
  }
  cylinder(desk, 0xdcddec, 110, 8, 0, 49, 0).scale.z = 0.58
  cylinder(desk, 0xe2e2f0, 109, 1, 0, 53.5, 0).scale.z = 0.58
  shade(desk, 47, 54, -4, 55, 44, 0.13)
  shade(desk, -47, 54, -8, 77, 54, 0.22)
  laptop(desk, -45, 54, 3, 0.2)
  mug(desk, 68, 54, -2)
  const sheet = group(desk, 29, 54, 21, -0.4)
  box(sheet, p.silver, 31, 1, 38, 0, 0, 0)
  box(sheet, 0xe0dff4, 31, 1, 38, 0, 0.6, 1)
  for (let i = 0; i < 4; i++) box(sheet, 0x9a99b3, 17, 1, 1.9, 0, 1.1, i * 5 - 9)
  box(sheet, p.purple, 3, 3, 32, 21, 2, 0, 1).rotation.y = 0.32
}
