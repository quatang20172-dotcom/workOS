import { describe, expect, it } from 'vitest'
import { deflateRawSync, deflateSync } from 'node:zlib'
import { extractDocument, ExtractError } from './knowledge-extract.server'

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
/** Minimal ZIP writer (deflate) so tests build real DOCX/XLSX containers without fixtures. */
function zip(files: Record<string, string>) {
  const locals: Buffer[] = []; const centrals: Buffer[] = []; let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8'), data = deflateRawSync(raw), nameBuf = Buffer.from(name, 'utf8'), crc = crc32(raw)
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBuf.length, 26)
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(offset, 42)
    locals.push(local, nameBuf, data); centrals.push(central, nameBuf); offset += 30 + nameBuf.length + data.length
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, cd, end]))
}
/** Builds a PDF from object bodies; `streams` maps object number → stream bytes (flate-compressed). */
function pdf(objects: Record<number, string>, streams: Record<number, string> = {}) {
  let out = '%PDF-1.4\n'
  for (const [num, body] of Object.entries(objects)) {
    const stream = streams[Number(num)]
    if (stream === undefined) { out += `${num} 0 obj\n${body}\nendobj\n`; continue }
    const data = deflateSync(Buffer.from(stream, 'latin1')).toString('latin1')
    out += `${num} 0 obj\n<< ${body} /Length ${data.length} /Filter /FlateDecode >>\nstream\n${data}\nendstream\nendobj\n`
  }
  out += 'trailer\n<< /Root 1 0 R >>\n%%EOF\n'
  return new Uint8Array(Buffer.from(out, 'latin1'))
}
const hex = (s: string) => [...s].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')

describe('knowledge document extraction', () => {
  it('reads DOCX paragraphs, tabs and tables with entities', () => {
    const doc = `<?xml version="1.0"?><w:document><w:body>
      <w:p><w:r><w:t>Bảng giá dịch vụ</w:t></w:r></w:p>
      <w:p><w:r><w:t xml:space="preserve">Logo &amp; nhận diện</w:t><w:tab/><w:t>2.000.000đ</w:t></w:r></w:p>
      <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Gói</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Giá</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>Cơ bản</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>500k</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
      <w:p><w:r><w:t>Hết</w:t></w:r></w:p></w:body></w:document>`
    const r = extractDocument('Bang-gia.DOCX', zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': doc }))
    expect(r.format).toBe('docx')
    expect(r.text).toContain('Bảng giá dịch vụ\nLogo & nhận diện\t2.000.000đ')
    expect(r.text).toContain('Gói | Giá\nCơ bản | 500k')
    expect(r.text.endsWith('Hết')).toBe(true)
  })
  it('reads XLSX shared and inline strings per sheet in workbook order', () => {
    const r = extractDocument('khach.xlsx', zip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="Khách &amp; giá" sheetId="1" r:id="rId1"/><sheet name="Trống" sheetId="2" r:id="rId2"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>Tên</t></si><si><r><t>Giá </t></r><r><t>(VND)</t></r></si><si><t>Lan</t></si></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>150000</v></c><c r="C2" t="b"><v>1</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Minh</t></is></c><c r="B3"/></row></sheetData></worksheet>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData/></worksheet>',
    }))
    expect(r).toMatchObject({ format: 'xlsx', sheets: ['Khách & giá', 'Trống'] })
    expect(r.text).toBe('## Khách & giá\nTên | Giá (VND)\nLan | 150000 | TRUE\nMinh')
  })
  it('reads a simple WinAnsi PDF with compressed content in page order', () => {
    const data = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [4 0 R 3 0 R] /Count 2 /Resources << /Font << /F1 5 0 R >> >> >>',
      3: '<< /Type /Page /Parent 2 0 R /Contents 7 0 R >>',
      4: '<< /Type /Page /Parent 2 0 R /Contents 6 0 R >>',
      5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      6: '', 7: '',
    }, {
      6: 'BT /F1 12 Tf 72 720 Td (Trang mot \\(1\\)) Tj 0 -14 Td [(Caf) 20 (\\351) -300 (gi\\341 r\\373)] TJ ET',
      7: 'BT /F1 12 Tf 72 720 Td (Trang hai) Tj T* (\\223quoted\\224) Tj ET',
    })
    const r = extractDocument('a.pdf', data)
    expect(r).toMatchObject({ format: 'pdf', pages: 2 })
    expect(r.text).toBe('Trang mot (1)\nCafé giá rû\n\nTrang hai\n“quoted”')
  })
  it('maps Type0 fonts through ToUnicode CMaps (Vietnamese from Word/Docs exports)', () => {
    const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap
1 begincodespacerange <0000> <FFFF> endcodespacerange
3 beginbfchar <0001> <${hex('H')}> <0002> <${hex('ợ')}> <0003> <${hex('p')}> endbfchar
1 beginbfrange <0010> <0012> <${hex('đ')}> endbfrange
1 beginbfrange <0020> <0021> [<${hex('ồ')}> <${hex('ng')}>] endbfrange
endcmap end end`
    const data = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      3: '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F0 5 0 R >> >> >>',
      4: '', 5: '<< /Type /Font /Subtype /Type0 /BaseFont /ABC+Arial /ToUnicode 6 0 R >>', 6: '',
    }, { 4: 'BT /F0 11 Tf 1 0 0 1 72 700 Tm <000100020003> Tj 1 0 0 1 72 680 Tm <00100020> Tj <0021> Tj ET', 6: cmap })
    expect(extractDocument('hop-dong.pdf', data).text).toBe('Hợp\nđồng')
  })
  it('does not split words when a generator places every glyph (Chrome/Skia style Td per glyph)', () => {
    const data = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>', 2: '<< /Type /Pages /Kids [3 0 R] >>',
      3: '<< /Type /Page /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', 4: '',
      5: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    }, { 4: 'BT /F1 20 Tf 1 0 0 -1 8 38 Tm (G) Tj 14 0 Td (i) Tj 5 0 Td (\\341) Tj 11 0 Td ( ) Tj 6 0 Td (m) Tj 17 0 Td (\\363) Tj 11 0 Td (i) Tj 60 0 Td (x) Tj ET BT 1 0 0 -1 8 60 Tm (Tiep) Tj ET' })
    expect(extractDocument('a.pdf', data).text).toBe('Giá mói x\nTiep')
  })
  it('reads text files and strips a BOM', () => {
    const r = extractDocument('ghi-chu.md', new TextEncoder().encode('\ufeff# Tiêu đề\r\n\r\n\r\n\r\nNội dung  \n'))
    expect(r).toMatchObject({ format: 'text', text: '# Tiêu đề\n\nNội dung', truncated: false })
    expect(extractDocument('a.csv', new TextEncoder().encode('a,b\n1,2')).text).toBe('a,b\n1,2')
  })
  it('truncates long text at 100k characters and flags it', () => {
    const r = extractDocument('dai.txt', new TextEncoder().encode('x'.repeat(120_000)))
    expect(r.text.length).toBe(100_000); expect(r.truncated).toBe(true)
  })
  it('rejects unsupported, renamed, scanned, encrypted and binary files with Vietnamese messages', () => {
    const bad = (name: string, data: Uint8Array, msg: RegExp) => { expect(() => extractDocument(name, data)).toThrow(ExtractError); expect(() => extractDocument(name, data)).toThrow(msg) }
    bad('a.doc', new Uint8Array([1, 2]), /Chỉ nhận PDF/)
    bad('a.docx', new TextEncoder().encode('not a zip'), /\.docx không hợp lệ/)
    bad('a.xlsx', new TextEncoder().encode('nope'), /\.xlsx không hợp lệ/)
    bad('a.pdf', new TextEncoder().encode('hello'), /không phải PDF/)
    bad('a.pdf', pdf({ 1: '<< /Type /Catalog /Pages 2 0 R >>', 2: '<< /Type /Pages /Kids [3 0 R] >>', 3: '<< /Type /Page /Contents 4 0 R >>', 4: '' }, { 4: 'q 100 0 0 100 0 0 cm /Im1 Do Q' }), /bản scan/)
    bad('a.pdf', new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << /Root 1 0 R /Encrypt 9 0 R >>'), /mã hóa/)
    bad('a.txt', new Uint8Array([0x50, 0, 0, 1, 2]), /nhị phân/)
    bad('a.docx', zip({ 'other.xml': '<x/>' }), /Không tìm thấy nội dung/)
  })
})
