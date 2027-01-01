// The standard way to say in a file that AI made the picture: the IPTC source type, in XMP (ADR-0063).
// Saving a picture in the browser strips what the model wrote into it, so Tandem writes this one.
const xmp = new TextEncoder().encode(
  '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta><?xpacket end="r"?>',
)
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))
const join = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}
const number = (value: number, little: boolean) => {
  const bytes = new Uint8Array(4)
  new DataView(bytes.buffer).setUint32(0, value, little)
  return bytes
}

function webp(file: Uint8Array, width: number, height: number) {
  const chunk = (name: string, data: Uint8Array) =>
    join(ascii(name), number(data.length, true), data, new Uint8Array(data.length % 2))
  let body = file.slice(12)
  if (String.fromCharCode(...body.slice(0, 4)) === 'VP8X') body[8] |= 4
  else {
    // A simple file has no room for metadata, so it gets the extended header: flags, then the size less one.
    const head = new Uint8Array(10)
    // Lossless files can hold transparency, and say so in the header.
    const alpha = String.fromCharCode(...body.slice(0, 4)) === 'VP8L' && body[12] & 16
    head[0] = 4 | (alpha ? 16 : 0)
    head.set(number(width - 1, true).slice(0, 3), 4)
    head.set(number(height - 1, true).slice(0, 3), 7)
    body = join(chunk('VP8X', head), body)
  }
  const all = join(ascii('WEBP'), body, chunk('XMP ', xmp))
  return join(ascii('RIFF'), number(all.length, true), all)
}
function png(file: Uint8Array) {
  const data = join(ascii('iTXtXML:com.adobe.xmp\0\0\0\0\0'), xmp)
  let crc = ~0
  for (const byte of data) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  // After the signature and the first chunk, which has a fixed length.
  return join(
    file.slice(0, 33),
    number(data.length - 4, false),
    data,
    number(~crc >>> 0, false),
    file.slice(33),
  )
}
/** The same WebP or PNG data URL, marked as made by AI. */
export function markAsAI(dataUrl: string, width: number, height: number) {
  const [head, body] = dataUrl.split(',')
  const file = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
  const marked = head.includes('webp') ? webp(file, width, height) : png(file)
  let text = ''
  // In parts, because a call takes only so many arguments.
  for (let i = 0; i < marked.length; i += 8192) text += String.fromCharCode(...marked.subarray(i, i + 8192))
  return head + ',' + btoa(text)
}
