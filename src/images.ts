import { markAsAI } from '../core/ai-mark.ts'
import { maxImageBytes } from '../core/attachments.ts'
import { imageLimit, imageSource, savedCover, coverSource, withoutLayout } from '../core/images.ts'
import type { Session, Version } from '../core/types.ts'

export const fileTypes = 'image/png,image/jpeg,image/webp'
export async function encodeImage(file: File) {
  if (!fileTypes.split(',').includes(file.type)) throw Error('Choose a PNG, JPEG or WebP image.')
  if (file.size > maxImageBytes) throw Error('Choose an image under 15 MB.')
  return (await shrink(file)).data
}
/** A picture a model made, in the size Tandem keeps, marked as made by AI. */
export async function keepPicture(file: Blob) {
  const { data, width, height } = await shrink(file).catch(() => {
    throw Error('The model sent a picture that can’t be opened. Try again.')
  })
  return markAsAI(data, width, height)
}
// The AI mark is added after this, so a little room is left for it.
async function shrink(file: Blob, room = imageLimit - 2000) {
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
      if (value.length <= room && value.startsWith('data:image/'))
        return { data: value, width: canvas.width, height: canvas.height }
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

/** Photos for one request to a model, made smaller when there are many: the host refuses one over 6 MB. */
export async function photosTogether(sources: string[]) {
  const most = 4_500_000
  const photos = await Promise.all(sources.map((src) => portable(src)))
  if (photos.reduce((n, data) => n + data.length, 0) <= most) return photos
  const each = Math.floor(most / photos.length)
  return Promise.all(
    photos.map(async (data) =>
      data.length <= each ? data : (await shrink(await (await fetch(data)).blob(), each)).data,
    ),
  )
}

export async function exportImages(s: Session) {
  const images: Record<string, string> = {}
  for (const id of Object.keys(s.images || {})) images[id] = await portable(imageSource(s, id))
  // Pictures that came with someone else's message. One that is gone must not stop the download.
  for (const { kind, id } of s.messages.flatMap((m) => m.attachments || []))
    if (kind === 'image' && !Object.hasOwn(images, id)) {
      const data = await Promise.resolve(imageSource(s, id)).then(portable).catch(() => '')
      if (data) images[id] = data
    }
  return images
}

export async function portableMarkdown(s: Session, v?: Version, intro = '') {
  const cover = v && coverSource(s, savedCover(s, v))
  const banner = cover ? '![Cover](' + (await portable(cover)) + ')\n\n' : ''
  let text = intro + banner + withoutLayout(v?.text || '')
  const ids = new Set(Array.from(text.matchAll(/!\[[^\]\n]*\]\(images\/([a-f0-9]{16})\)/g), (m) => m[1]))
  for (const id of ids) {
    // Also one from someone else's message, which is not in s.images.
    const source = imageSource(s, id)
    if (!source) continue
    const data = await portable(source)
    text = text.replaceAll('(images/' + id + ')', '(' + data + ')')
  }
  return text
}

async function png(source: string) {
  const image = new Image()
  image.src = await portable(source)
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('Could not export an image.')
  return {
    data: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  }
}
/** The pictures one version uses, as PNG, by the address its text gives them. */
export async function pngPictures(s: Session, v: Version) {
  const cover = coverSource(s, savedCover(s, v))
  const pictures = new Map<string, Awaited<ReturnType<typeof png>>>()
  for (const [address, id] of v.text.matchAll(/images\/([a-f0-9]{16})/g)) {
    const source = imageSource(s, id)
    if (source && !pictures.has(address)) pictures.set(address, await png(source))
  }
  return { cover: cover ? await png(cover) : undefined, pictures }
}
