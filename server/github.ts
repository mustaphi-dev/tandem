import { maxImageBytes, maxText, textTypes } from '../core/attachments.ts'
import { LinkError, readCapped } from './drive.ts'

const invalid = 'Paste a GitHub link to one file, or to a repository for its README.'
const missing =
  'This file isn’t public, or it doesn’t exist. Download it and upload it from your device.'
const unsupported = 'Choose a text or code file, or a PNG, JPEG or WebP image.'
const images = ['image/png', 'image/jpeg', 'image/webp']

// Build the download from the parts of the link. The host is always GitHub's file host, and
// anything else in the link, such as a private file's token, is dropped.
export function githubFile(value: string) {
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port)
    throw new LinkError(invalid)
  const parts = url.pathname.split('/').filter(Boolean)
  const [owner, name = ''] = parts
  const repo = name.replace(/\.git$/, '')
  if (!/^[a-z\d-]{1,39}$/i.test(owner || '') || !/^(?!\.{1,2}$)[\w.-]{1,100}$/.test(repo))
    throw new LinkError(invalid)
  let path: string[]
  if (url.hostname === 'raw.githubusercontent.com') path = parts.slice(2)
  else if (url.hostname !== 'github.com') throw new LinkError(invalid)
  else if (parts.length === 2) path = ['HEAD', 'README.md']
  else if (['blob', 'raw'].includes(parts[2])) path = parts.slice(3)
  else throw new LinkError(invalid)
  if (path.length < 2) throw new LinkError(invalid)
  let file: string
  try {
    file = decodeURIComponent(path.at(-1)!).replace(/[\/\\\p{C}]/gu, '')
  } catch {
    throw new LinkError(invalid)
  }
  return {
    download: ['https://raw.githubusercontent.com', owner, repo, ...path].join('/'),
    name: /^readme\.md$/i.test(file) ? repo + ' ' + file : file,
  }
}

export async function readGitHub(value: string, signal: AbortSignal) {
  const { download, name } = githubFile(value)
  const response = await fetch(download, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    redirect: 'manual',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) {
    await response.body?.cancel()
    if (response.status === 429) throw new LinkError('GitHub is busy. Try again later.')
    if (response.status >= 500) throw new LinkError('GitHub isn’t responding. Try again.')
    throw new LinkError(missing)
  }
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || ''
  const image = images.includes(type)
  if (!image && !textTypes.split(',').some((ext) => name.toLowerCase().endsWith(ext))) {
    await response.body?.cancel()
    throw new LinkError(unsupported)
  }
  const data = image
    ? await readCapped(response, maxImageBytes, 'Choose an image under 15 MB.')
    : await readCapped(response, maxText * 4, 'Choose a shorter file.')
  return { name, mime: image ? type : 'text/plain', data }
}

/** The GitHub links that lead nowhere. Only GitHub's own site is asked, and only for the page's path. */
export async function missingOnGitHub(urls: string[], signal: AbortSignal) {
  const found = await Promise.all(
    urls.map(async (value) => {
      const url = URL.parse(value)
      if (!url || !/^(www\.)?github\.com$/.test(url.hostname)) return false
      try {
        const response = await fetch('https://github.com' + url.pathname, {
          method: 'HEAD',
          signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
          // A renamed repository answers with its new address, so it exists.
          redirect: 'manual',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        })
        return response.status === 404
      } catch {
        return false
      }
    }),
  )
  return urls.filter((_, index) => found[index])
}
