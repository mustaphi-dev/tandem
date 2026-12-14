import { maxImageBytes } from '../core/attachments.ts'
import { imageLimit, imageSource, savedCover, coverSource } from '../core/images.ts'
import type { Session, Version } from '../core/types.ts'

export const fileTypes = 'image/png,image/jpeg,image/webp'
export async function encodeImage(file: File) {
  if (!fileTypes.split(',').includes(file.type)) throw Error('Choose a PNG, JPEG or WebP image.')
  if (file.size > maxImageBytes) throw Error('Choose an image under 15 MB.')
  const source = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = source
    await image.decode()
    if (image.naturalWidth * image.naturalHeight > 60_000_000) throw Error()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error()
    // Bound each stored row. Re-encoding also strips camera and location metadata.
    let scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight))
    for (let attempt = 0; attempt < 8; attempt++, scale *= 0.77) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      const value = canvas.toDataURL('image/webp', 0.88)
      if (value.length <= imageLimit && value.startsWith('data:image/')) return value
    }
    throw Error()
  } catch {
    throw Error('Could not read that image. Try a smaller PNG, JPEG or WebP.')
  } finally {
    URL.revokeObjectURL(source)
  }
}

export async function portable(src?: string) {
  if (!src) throw Error('Image unavailable.')
  if (src.startsWith('data:')) return src
  const res = await fetch(src)
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/'))
    throw Error('Image unavailable. Retry the download.')
  const blob = await res.blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('Could not export an image.'))
    reader.readAsDataURL(blob)
  })
}

export async function exportImages(s: Session) {
  const images: Record<string, string> = {}
  for (const id of Object.keys(s.images || {})) images[id] = await portable(imageSource(s, id))
  return images
}

export async function portableMarkdown(s: Session, v?: Version, intro = '') {
  const cover = v && coverSource(s, savedCover(s, v))
  const banner = cover ? '![Cover](' + (await portable(cover)) + ')\n\n' : ''
  let text = intro + banner + (v?.text || '')
  const ids = new Set(Array.from(text.matchAll(/!\[[^\]\n]*\]\(images\/([a-f0-9]{16})\)/g), (m) => m[1]))
  for (const id of ids) {
    if (!Object.hasOwn(s.images || {}, id)) continue
    const data = await portable(imageSource(s, id))
    text = text.replaceAll('(images/' + id + ')', '(' + data + ')')
  }
  return text
}
