import { maxImageBytes, maxText, textTypes } from '../core/attachments.ts'

const invalid = 'Use a Google Drive file, Docs or Sheets link.'
const privateFile =
  'This file isn’t accessible by link. Download it from Drive and upload it from your device.'
const unsupported = 'Choose a Google Doc, Sheet, text file or PNG, JPEG or WebP image.'
const idPattern = /^[\w-]{10,200}$/
const imageExtensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

export class DriveError extends Error {}

function parseURL(value: string, base?: URL) {
  try {
    return new URL(value, base)
  } catch {
    return null
  }
}

// Build a download from the selected file ID. Never proxy a supplied URL,
// send visitor credentials to Google, or store the share link with the file.
export function driveExport(value: string) {
  const input = parseURL(value)
  if (!input || input.protocol !== 'https:' || input.username || input.password || input.port)
    throw new DriveError(invalid)
  const { hostname, pathname, searchParams } = input
  let download: URL,
    extension = ''
  if (hostname === 'docs.google.com') {
    const match = /^\/(document|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/.exec(pathname)
    if (!match || !idPattern.test(match[2])) throw new DriveError(invalid)
    extension = match[1] === 'document' ? 'txt' : 'csv'
    download = new URL('https://docs.google.com/' + match[1] + '/d/' + match[2] + '/export')
    download.searchParams.set('format', extension)
    const gid = searchParams.get('gid') || new URLSearchParams(input.hash.slice(1)).get('gid')
    if (extension === 'csv' && gid && /^\d{1,12}$/.test(gid)) download.searchParams.set('gid', gid)
  } else if (hostname === 'drive.google.com') {
    const id =
      /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/.exec(pathname)?.[1] ??
      (['/open', '/uc'].includes(pathname) ? searchParams.get('id') : null)
    if (!id || !idPattern.test(id)) throw new DriveError(invalid)
    download = new URL('https://drive.usercontent.google.com/download')
    download.searchParams.set('id', id)
    download.searchParams.set('export', 'download')
  } else throw new DriveError(invalid)
  const key = searchParams.get('resourcekey')
  if (key && /^[\w-]{1,150}$/.test(key)) download.searchParams.set('resourcekey', key)
  return { download, extension }
}

function fileInfo(headers: Headers, extension: string) {
  const mime = headers.get('content-type')?.split(';')[0].trim().toLowerCase() || ''
  if (mime === 'text/html' || mime === 'application/xhtml+xml') throw new DriveError(privateFile)
  const disposition = headers.get('content-disposition') || ''
  let name = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  if (name) {
    try {
      name = decodeURIComponent(name)
    } catch {
      name = undefined
    }
  }
  name = (name || disposition.match(/filename="?([^";]+)/i)?.[1] || '')
    .replace(/[\/\\\p{C}]/gu, '')
    .trim()
  const imageExt = imageExtensions.get(mime)
  if (!extension && imageExt)
    return { name: name || 'Drive image.' + imageExt, mime, limit: maxImageBytes }
  if (extension) {
    if (!['text/plain', 'text/csv', 'application/octet-stream', 'application/csv'].includes(mime))
      throw new DriveError(unsupported)
    if (!name) name = extension === 'csv' ? 'Google Sheet' : 'Google Doc'
    if (!name.toLowerCase().endsWith('.' + extension)) name += '.' + extension
  } else {
    if (!name && mime === 'text/plain') name = 'Drive file.txt'
    if (!name && mime === 'text/csv') name = 'Drive file.csv'
    if (!textTypes.split(',').some((e) => name?.toLowerCase().endsWith(e)))
      throw new DriveError(unsupported)
  }
  return { name, mime: 'text/plain', limit: maxText * 4 }
}

async function downloadFile(url: URL, signal: AbortSignal) {
  for (let hop = 0; hop <= 4; hop++) {
    const response = await fetch(url.href, {
      signal,
      redirect: 'manual',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (response.ok) return response
    await response.body?.cancel()
    const location = response.headers.get('location')
    if (response.status === 429) throw new DriveError('Google Drive is busy. Try again later.')
    if (!location || response.status < 300 || response.status >= 400) throw new DriveError(privateFile)
    const next = parseURL(location, url)
    if (
      !next ||
      next.protocol !== 'https:' ||
      next.port ||
      next.username ||
      next.password ||
      !(
        next.hostname.endsWith('.googleusercontent.com') ||
        ['docs.google.com', 'drive.usercontent.google.com', 'drive.google.com'].includes(next.hostname)
      )
    )
      throw new DriveError(privateFile)
    url = next
  }
  throw new DriveError(privateFile)
}

export async function readDrive(value: string, signal: AbortSignal) {
  const { download, extension } = driveExport(value)
  const response = await downloadFile(download, AbortSignal.any([signal, AbortSignal.timeout(20000)]))
  const reader = response.body?.getReader()
  if (!reader) throw new DriveError('Drive returned an empty file.')
  try {
    const { name, mime, limit } = fileInfo(response.headers, extension)
    const message =
      limit === maxImageBytes ? 'Choose an image under 15 MB.' : 'Choose a shorter file or sheet.'
    if (Number(response.headers.get('content-length')) > limit) throw new DriveError(message)
    const chunks: Uint8Array[] = []
    let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) throw new DriveError(message)
      chunks.push(value)
    }
    if (!total) throw new DriveError('Drive returned an empty file.')
    const data = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      data.set(chunk, offset)
      offset += chunk.length
    }
    return { name, mime, data }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
