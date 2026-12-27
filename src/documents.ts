import { maxText, readAttachment, textAttachment } from '../core/attachments.ts'
import { encodeImage } from './images.ts'
import { zipTexts } from './imports/sources.js'

export const documentTypes = '.pdf,.docx'
const maxBytes = 20 * 1024 * 1024

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
    if (name) return entities[name] ?? all
    const code = hex ? parseInt(hex, 16) : Number(dec)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })

/** The words in a Word document's main part. Deleted text, headers and pictures are left out. */
export function wordText(xml: string) {
  let out = ''
  // Fallbacks repeat a text box for old versions of Word.
  const body = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '')
  for (const [tag, text] of body.matchAll(
    /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(?:tab|br|cr|numPr)(?:\s[^>]*)?\/?>|<\/w:(?:p|tc|tr)>/g,
  )) {
    if (text !== undefined) out += decode(text)
    else if (tag.startsWith('<w:tab')) out += '\t'
    else if (tag.startsWith('<w:numPr')) out += '- '
    // A table row stays on one line, with a tab between its cells.
    else if (tag === '</w:tc>') out = out.trimEnd() + '\t'
    else out += '\n'
  }
  return out
}

async function pdfText(file: File) {
  // Loaded only when someone attaches a PDF. The legacy build also covers older browsers.
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    // @ts-expect-error The worker file has no types.
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  ])
  // ponytail: reads on the main thread, and stops at maxText. Use a real worker if long PDFs stutter.
  Object.assign(globalThis, { pdfjsWorker: worker })
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 })
  try {
    const doc = await task.promise
    let text = ''
    let page = 0
    while (page < doc.numPages && text.length <= maxText) {
      const { items } = await (await doc.getPage(++page)).getTextContent()
      for (const item of items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '')
      text += '\n\n'
    }
    return text
  } finally {
    await task.destroy()
  }
}

/** Reads any file people can attach. PDF and Word files are read on this device, and only their text is kept. */
export async function readFile(file: File) {
  const type = /\.(pdf|docx?)$/i.exec(file.name)?.[1].toLowerCase()
  if (!type) return readAttachment(file, encodeImage)
  if (type === 'doc') throw Error('Save this file as .docx or PDF, then attach it again.')
  if (file.size > maxBytes) throw Error('Choose a file under 20 MB.')
  let text: string
  try {
    text =
      type === 'pdf' ? await pdfText(file) : wordText((await zipTexts(file, /^word\/document\.xml$/))[0])
  } catch (e) {
    throw Error(
      (e as Error).name === 'PasswordException'
        ? 'This PDF is locked with a password. Attach an unlocked copy.'
        : 'Tandem couldn’t read ' + file.name + '. It may be damaged or locked.',
    )
  }
  text = text
    .replaceAll('\0', '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!text)
    throw Error(
      'No text found in ' + file.name + '. If it’s a scan, attach a photo of the page instead.',
    )
  // The name says so when only the start fits, to the person and to the models.
  const cut = text.length > maxText
  return {
    item: textAttachment((cut ? 'Start of ' : '') + file.name, text.slice(0, maxText)),
    data: undefined,
  }
}
