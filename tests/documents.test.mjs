import assert from 'node:assert/strict'
import test from 'node:test'
import { deflateRawSync, crc32 } from 'node:zlib'
import { maxText } from '../core/attachments.ts'
import { readFile, wordText } from '../src/documents.ts'

function zip(name, text) {
  const raw = Buffer.from(text)
  const packed = deflateRawSync(raw)
  const path = Buffer.from(name)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(path.length, 26)
  const entry = Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50, 0)
  entry.writeUInt16LE(8, 10)
  entry.writeUInt32LE(crc32(raw), 16)
  entry.writeUInt32LE(packed.length, 20)
  entry.writeUInt32LE(raw.length, 24)
  entry.writeUInt16LE(path.length, 28)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(46 + path.length, 12)
  end.writeUInt32LE(30 + path.length + packed.length, 16)
  return [local, path, packed, entry, path, end]
}
const word = (body) =>
  new File(zip('word/document.xml', '<w:document>' + body + '</w:document>'), 'cv.docx')
const p = (text) => '<w:p><w:r><w:t xml:space="preserve">' + text + '</w:t></w:r></w:p>'

function pdf(pages) {
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Count ' +
      pages.length +
      '/Kids[' +
      pages.map((_, i) => 4 + i * 2 + ' 0 R').join(' ') +
      ']>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ]
  pages.forEach((lines, i) => {
    const draw =
      'BT /F1 12 Tf 14 TL 40 740 Td ' + lines.map((l) => '(' + l + ') Tj T*').join(' ') + ' ET'
    objects.push(
      '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ' +
        (5 + i * 2) +
        ' 0 R>>',
      '<</Length ' + draw.length + '>>stream\n' + draw + '\nendstream',
    )
  })
  let out = '%PDF-1.4\n'
  const at = objects.map((o, i) => {
    const start = out.length
    out += i + 1 + ' 0 obj' + o + 'endobj\n'
    return start
  })
  const xref = out.length
  out += 'xref\n0 ' + (at.length + 1) + '\n0000000000 65535 f \n'
  out += at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')
  out += 'trailer<</Size ' + (at.length + 1) + '/Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF'
  return new File([out], 'cv.PDF')
}

test('a Word file keeps its words, lists and tables, and drops deleted text', async () => {
  const { item } = await readFile(
    word(
      p('Ada &amp; Co &#8211; CV') +
        '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Python</w:t></w:r></w:p>' +
        '<w:p><w:del><w:r><w:delText>Old job</w:delText></w:r></w:del></w:p>' +
        '<w:tbl><w:tr><w:tc>' +
        p('Year') +
        '</w:tc><w:tc>' +
        p('2025') +
        '</w:tc></w:tr></w:tbl>',
    ),
  )
  assert.equal(item.kind, 'file')
  assert.equal(item.name, 'cv.docx')
  assert.equal(item.text, 'Ada & Co – CV\n- Python\n\nYear\t2025')
  assert.equal(
    wordText('<mc:Choice>' + p('A') + '</mc:Choice><mc:Fallback>' + p('A') + '</mc:Fallback>'),
    'A\n',
  )
})
test('a PDF is read page by page', async () => {
  const { item } = await readFile(pdf([['Ada Okafor', 'Engineer'], ['Page two']]))
  assert.equal(item.text, 'Ada Okafor\nEngineer\n\nPage two')
})
test('a long document keeps its start and says so', async () => {
  const { item } = await readFile(word(p('word '.repeat(maxText / 4))))
  assert.equal(item.name, 'Start of cv.docx')
  assert.equal(item.text.length, maxText)
  const long = await readFile(pdf(Array.from({ length: 240 }, () => Array(50).fill('x'.repeat(90)))))
  assert.equal(long.item.name, 'Start of cv.PDF')
})
test('files with nothing to read say what to do', async () => {
  await assert.rejects(readFile(pdf([[]])), /scan/)
  await assert.rejects(readFile(word('<w:p/>')), /No text found/)
  await assert.rejects(readFile(new File(['nope'], 'cv.pdf')), /couldn’t read cv\.pdf/)
  await assert.rejects(readFile(new File(['nope'], 'cv.docx')), /couldn’t read cv\.docx/)
  await assert.rejects(readFile(new File(['nope'], 'cv.doc')), /Save this file as \.docx/)
  await assert.rejects(
    readFile(new File([new Uint8Array(50 * 1024 * 1024 + 1)], 'cv.pdf')),
    /under 50 MB/,
  )
})
