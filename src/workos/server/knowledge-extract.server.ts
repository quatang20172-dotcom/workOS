// Text extraction for Knowledge uploads: PDF, DOCX, XLSX, TXT/MD/CSV. No third-party parser: ZIP via node:zlib,
// Office XML by tokenizing, PDF by a small object/content-stream reader that honours ToUnicode CMaps (Word/Google Docs
// exports, Vietnamese text). Scanned PDFs (images only), encrypted PDFs and ZIP64 archives are rejected with a clear message.
import { inflateRawSync, inflateSync } from 'node:zlib'

export type Extracted = { text: string; format: 'pdf' | 'docx' | 'xlsx' | 'text'; pages?: number; sheets?: string[]; truncated: boolean }
export class ExtractError extends Error {}

const MAX_TEXT = 100_000
const MAX_ENTRY = 30_000_000
const latin1 = (b: Uint8Array) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('latin1')
const tidy = (t: string) => t.replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim()
function finish(text: string, format: Extracted['format'], extra: Partial<Extracted> = {}): Extracted {
  const clean = tidy(text)
  if (!clean) throw new ExtractError(format === 'pdf' ? 'PDF không có lớp chữ (có thể là bản scan/ảnh). Bạn xuất lại PDF từ Word/Google Docs hoặc dán văn bản.' : 'Tệp không có nội dung chữ.')
  return { text: clean.slice(0, MAX_TEXT), format, truncated: clean.length > MAX_TEXT, ...extra }
}

// ── ZIP ────────────────────────────────────────────────────────────────────
export function unzip(data: Uint8Array, want: (name: string) => boolean): Map<string, Uint8Array> {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new ExtractError('Tệp Office không hợp lệ (không đọc được cấu trúc ZIP).')
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16)
  if (count === 0xffff || p === 0xffffffff) throw new ExtractError('Tệp quá lớn (ZIP64) chưa được hỗ trợ.')
  const out = new Map<string, Uint8Array>(); let total = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new ExtractError('Tệp Office bị hỏng.')
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24)
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8')
    p += 46 + nlen + elen + clen
    if (!want(name)) continue
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw new ExtractError('Tệp Office bị hỏng.')
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(start, start + csize)
    if (usize > MAX_ENTRY || (total += usize) > MAX_ENTRY * 2) throw new ExtractError('Nội dung tệp quá lớn để đọc.')
    if (method === 0) out.set(name, new Uint8Array(raw))
    else if (method === 8) out.set(name, new Uint8Array(inflateRawSync(raw, { maxOutputLength: MAX_ENTRY })))
    else throw new ExtractError('Tệp dùng kiểu nén chưa hỗ trợ.')
  }
  return out
}
const xmlText = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&')
const utf8 = (b?: Uint8Array) => b ? Buffer.from(b).toString('utf8') : ''

// ── DOCX ───────────────────────────────────────────────────────────────────
export function extractDocx(data: Uint8Array): Extracted {
  const files = unzip(data, n => n === 'word/document.xml')
  const xml = utf8(files.get('word/document.xml'))
  if (!xml) throw new ExtractError('Không tìm thấy nội dung văn bản trong tệp DOCX.')
  let out = ''; let table = 0
  const token = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>|<(\/?)w:(p|tc|tr|tbl)\b[^>]*?(\/?)>/g
  for (let m: RegExpExecArray | null; (m = token.exec(xml));) {
    if (m[1] !== undefined) { out += xmlText(m[1]); continue }
    if (m[2]) { out += m[2] === 'tab' ? '\t' : '\n'; continue }
    const closing = m[3] === '/', tag = m[4], selfClose = m[5] === '/'
    if (tag === 'tbl') { table += closing ? -1 : selfClose ? 0 : 1; if (closing) out += '\n'; continue }
    if (!closing && !selfClose) continue
    if (tag === 'p') out += table > 0 ? ' ' : '\n'
    else if (tag === 'tc') out = out.replace(/ +$/, '') + ' | '
    else if (tag === 'tr') out = out.replace(/ \| $/, '') + '\n'
  }
  return finish(out, 'docx')
}

// ── XLSX ───────────────────────────────────────────────────────────────────
export function extractXlsx(data: Uint8Array): Extracted {
  const files = unzip(data, n => n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
  const workbook = utf8(files.get('xl/workbook.xml'))
  if (!workbook) throw new ExtractError('Không tìm thấy bảng tính trong tệp XLSX.')
  const rels = new Map([...utf8(files.get('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b[^>]*>/g)].map(m => [/Id="([^"]+)"/.exec(m[0])?.[1] ?? '', /Target="([^"]+)"/.exec(m[0])?.[1] ?? '']))
  const shared = [...utf8(files.get('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(t => xmlText(t[1])).join(''))
  const sheets: string[] = []; let out = ''
  for (const s of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = xmlText(/name="([^"]*)"/.exec(s[0])?.[1] ?? 'Sheet')
    const rid = /r:id="([^"]+)"/.exec(s[0])?.[1] ?? ''
    const target = (rels.get(rid) ?? '').replace(/^\/?(xl\/)?/, '')
    const xml = utf8(files.get(`xl/${target}`))
    if (!xml) continue
    sheets.push(name)
    const rows: string[] = []
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      if (rows.length >= 5000) break
      const cells: string[] = []
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const type = /\bt="([^"]+)"/.exec(c[1])?.[1]
        const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1]
        const value = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? [...(c[2] ?? '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(t => xmlText(t[1])).join('') : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : xmlText(v ?? '')
        cells.push(value.replace(/\s+/g, ' ').trim())
      }
      while (cells.length && !cells.at(-1)) cells.pop()
      if (cells.length) rows.push(cells.join(' | '))
    }
    if (rows.length) out += `## ${name}\n${rows.join('\n')}\n\n`
  }
  return finish(out, 'xlsx', { sheets })
}

// ── PDF ────────────────────────────────────────────────────────────────────
type PdfVal = number | string | boolean | null | PdfName | PdfRef | PdfStr | PdfVal[] | PdfDict
type PdfName = { n: string }; type PdfRef = { r: number }; type PdfStr = { s: string }
type PdfDict = { d: Record<string, PdfVal> }
const isDict = (v: unknown): v is PdfDict => !!v && typeof v === 'object' && 'd' in v
const isRef = (v: unknown): v is PdfRef => !!v && typeof v === 'object' && 'r' in v
const isName = (v: unknown): v is PdfName => !!v && typeof v === 'object' && 'n' in v

class Lexer {
  i = 0
  constructor(readonly s: string, start = 0) { this.i = start }
  ws() { const s = this.s; for (;;) { const c = s.charCodeAt(this.i); if (c === 37) { while (this.i < s.length && s[this.i] !== '\n' && s[this.i] !== '\r') this.i++ } else if (c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0) this.i++; else return } }
  value(depth = 0): PdfVal | { op: string } | undefined {
    if (depth > 60) throw new ExtractError('PDF lồng quá sâu.')
    this.ws(); const s = this.s; const c = s[this.i]
    if (c === undefined) return undefined
    if (c === '/') { let j = this.i + 1; while (j < s.length && !/[\s/<>[\]()%{}]/.test(s[j])) j++; const n = s.slice(this.i + 1, j).replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))); this.i = j; return { n } }
    if (c === '(') return { s: this.literal() }
    if (c === '<' && s[this.i + 1] === '<') {
      this.i += 2; const d: Record<string, PdfVal> = {}
      for (;;) { this.ws(); if (s.startsWith('>>', this.i)) { this.i += 2; return { d } } const k = this.value(depth + 1); if (k === undefined) return { d }; const v = this.value(depth + 1); if (isName(k)) d[k.n] = (v && typeof v === 'object' && 'op' in v ? null : v) as PdfVal }
    }
    if (c === '<') { const j = s.indexOf('>', this.i); const hex = s.slice(this.i + 1, j < 0 ? s.length : j).replace(/[^0-9a-f]/gi, ''); this.i = j < 0 ? s.length : j + 1; let out = ''; for (let k = 0; k < hex.length; k += 2) out += String.fromCharCode(parseInt((hex.slice(k, k + 2) + '0').slice(0, 2), 16)); return { s: out } }
    if (c === '[') { this.i++; const a: PdfVal[] = []; for (;;) { this.ws(); if (s[this.i] === ']') { this.i++; return a } if (this.i >= s.length) return a; const v = this.value(depth + 1); if (v === undefined) return a; if (!(v && typeof v === 'object' && 'op' in v)) a.push(v as PdfVal) } }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') { this.i++; return { op: c } }
    let j = this.i; while (j < s.length && !/[\s/<>[\]()%{}]/.test(s[j])) j++
    if (j === this.i) j++
    const word = s.slice(this.i, j); this.i = j
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      // "12 0 R" reference
      const save = this.i; const m = /^\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(save, save + 24))
      if (m && /^\d+$/.test(word)) { this.i = save + m[0].length; return { r: Number(word) } }
      return Number(word)
    }
    if (word === 'true' || word === 'false') return word === 'true'
    if (word === 'null') return null
    return { op: word }
  }
  literal() {
    const s = this.s; let depth = 0; let out = ''; this.i++
    while (this.i < s.length) {
      const c = s[this.i++]
      if (c === '\\') {
        const n = s[this.i++]
        if (n === 'n') out += '\n'; else if (n === 'r') out += '\r'; else if (n === 't') out += '\t'; else if (n === 'b') out += '\b'; else if (n === 'f') out += '\f'
        else if (n === '\r') { if (s[this.i] === '\n') this.i++ } else if (n === '\n') { /* line continuation */ }
        else if (n >= '0' && n <= '7') { let o = n; while (o.length < 3 && s[this.i] >= '0' && s[this.i] <= '7') o += s[this.i++]; out += String.fromCharCode(parseInt(o, 8) & 255) }
        else out += n ?? ''
      } else if (c === '(') { depth++; out += c } else if (c === ')') { if (depth-- === 0) break; out += c } else out += c
    }
    return out
  }
}

type CMap = { map: Map<string, string>; bytes: number }
function parseCMap(text: string): CMap {
  const map = new Map<string, string>(); let bytes = 1
  const hex = (h: string) => h.replace(/[^0-9a-f]/gi, '')
  const uni = (h: string) => { const x = hex(h); let o = ''; for (let i = 0; i < x.length; i += 4) { const cu = parseInt(x.slice(i, i + 4).padEnd(4, '0'), 16); o += String.fromCharCode(cu) } return o }
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text)
  if (cs) { const first = /<([0-9a-fA-F]+)>/.exec(cs[1]); if (first) bytes = Math.max(1, Math.ceil(first[1].length / 2)) }
  for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) { map.set(hex(m[1]).toLowerCase(), uni(m[2])); bytes = Math.max(bytes, Math.ceil(m[1].length / 2)) }
  for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16), width = m[1].length
      if (hi - lo > 65535) continue
      if (m[3].startsWith('[')) { const list = [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].map(x => uni(x[1])); for (let k = 0; k <= hi - lo && k < list.length; k++) map.set((lo + k).toString(16).padStart(width, '0'), list[k]) }
      else { const base = hex(m[3]); const head = base.slice(0, -4), tail = parseInt(base.slice(-4) || '0', 16); for (let k = 0; k <= hi - lo; k++) map.set((lo + k).toString(16).padStart(width, '0'), uni(head + (tail + k).toString(16).padStart(4, '0'))) }
      bytes = Math.max(bytes, Math.ceil(width / 2))
    }
  }
  return { map, bytes }
}
// WinAnsi bytes 0x80–0x9F that differ from Latin-1.
const WIN: Record<number, string> = { 0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ' }

export function extractPdf(data: Uint8Array): Extracted {
  const src = latin1(data)
  if (!src.startsWith('%PDF')) throw new ExtractError('Tệp không phải PDF hợp lệ.')
  if (/\/Encrypt\s/.test(src.slice(-4096)) || /\/Encrypt\s+\d+\s+\d+\s+R/.test(src)) throw new ExtractError('PDF đang được mã hóa hoặc đặt mật khẩu. Bạn mở khóa rồi tải lại.')
  const objects = new Map<number, PdfVal>(); const streams = new Map<number, { dict: PdfDict; raw: string }>()
  for (const m of src.matchAll(/(?:^|[\s>])(\d+)\s+(\d+)\s+obj\b/g)) {
    const num = Number(m[1]); const lex = new Lexer(src, m.index! + m[0].length)
    let value: PdfVal | { op: string } | undefined
    try { value = lex.value() } catch { continue }
    if (value && typeof value === 'object' && 'op' in value) continue
    objects.set(num, value as PdfVal)
    if (isDict(value)) {
      lex.ws()
      if (src.startsWith('stream', lex.i)) {
        let start = lex.i + 6; if (src[start] === '\r') start++; if (src[start] === '\n') start++
        const len = value.d.Length
        const end = typeof len === 'number' && /^\s*endstream/.test(src.slice(start + len, start + len + 24)) ? start + len : src.indexOf('endstream', start)
        if (end > start) streams.set(num, { dict: value, raw: src.slice(start, end) })
      }
    }
  }
  const get = (v: PdfVal | undefined): PdfVal | undefined => isRef(v) ? objects.get(v.r) : v
  const decoded = new Map<number, string>()
  const decode = (num: number): string | null => {
    if (decoded.has(num)) return decoded.get(num)!
    const st = streams.get(num); if (!st) return null
    const filter = get(st.dict.d.Filter); const filters = (Array.isArray(filter) ? filter : filter ? [filter] : []).map(f => isName(f) ? f.n : '')
    let bytes: Buffer = Buffer.from(st.raw, 'latin1')
    for (const f of filters) {
      if (f === 'FlateDecode' || f === 'Fl') { try { bytes = inflateSync(bytes, { maxOutputLength: MAX_ENTRY }) } catch { try { bytes = inflateRawSync(bytes.subarray(2), { maxOutputLength: MAX_ENTRY }) } catch { return null } } }
      else return null
    }
    const out = bytes.toString('latin1'); decoded.set(num, out); return out
  }
  // Objects inside object streams (PDF 1.5+): fonts and pages often live there.
  for (const [num, st] of streams) {
    if (!(isName(st.dict.d.Type) && st.dict.d.Type.n === 'ObjStm')) continue
    const body = decode(num); if (!body) continue
    const n = Number(st.dict.d.N) || 0, first = Number(st.dict.d.First) || 0
    const head = new Lexer(body); const pairs: [number, number][] = []
    for (let k = 0; k < n; k++) { const a = head.value(), b = head.value(); if (typeof a === 'number' && typeof b === 'number') pairs.push([a, b]) }
    for (const [obj, off] of pairs) { if (objects.has(obj)) continue; try { const v = new Lexer(body, first + off).value(); if (!(v && typeof v === 'object' && 'op' in v)) objects.set(obj, v as PdfVal) } catch { /* skip */ } }
  }
  const dict = (v: PdfVal | undefined) => { const x = get(v); return isDict(x) ? x : undefined }
  // Page order from the page tree; fall back to object order.
  const pages: PdfDict[] = []
  const root = [...objects.values()].find(v => isDict(v) && isName(v.d.Type) && v.d.Type.n === 'Catalog') as PdfDict | undefined
  const walk = (node: PdfDict | undefined, inherited: PdfVal | undefined, depth: number) => {
    if (!node || depth > 30 || pages.length > 2000) return
    const res = node.d.Resources ?? inherited
    if (isName(node.d.Type) && node.d.Type.n === 'Page') { pages.push({ d: { ...node.d, Resources: res as PdfVal } }); return }
    const kids = get(node.d.Kids); if (Array.isArray(kids)) for (const k of kids) walk(dict(k), res, depth + 1)
  }
  walk(dict(root?.d.Pages), undefined, 0)
  if (!pages.length) for (const v of objects.values()) if (isDict(v) && isName(v.d.Type) && v.d.Type.n === 'Page') pages.push(v)

  const cmaps = new Map<string, CMap | null>()
  const fontInfo = (font: PdfDict | undefined): { cmap: CMap | null; two: boolean } => {
    if (!font) return { cmap: null, two: false }
    const key = JSON.stringify(font.d.ToUnicode ?? null) + (isName(font.d.BaseFont) ? font.d.BaseFont.n : '')
    if (!cmaps.has(key)) { const ref = font.d.ToUnicode; const text = isRef(ref) ? decode(ref.r) : null; cmaps.set(key, text ? parseCMap(text) : null) }
    return { cmap: cmaps.get(key) ?? null, two: isName(font.d.Subtype) && font.d.Subtype.n === 'Type0' }
  }
  const show = (raw: string, f: { cmap: CMap | null; two: boolean }) => {
    if (f.cmap) {
      const n = f.cmap.bytes || (f.two ? 2 : 1); let out = ''
      for (let i = 0; i < raw.length; i += n) { let h = ''; for (let k = 0; k < n; k++) h += (raw.charCodeAt(i + k) || 0).toString(16).padStart(2, '0'); out += f.cmap.map.get(h) ?? (n === 1 ? raw[i] : '') }
      return out
    }
    if (f.two) return '' // CID font without ToUnicode: glyph ids are not text.
    let out = ''; for (const ch of raw) { const c = ch.charCodeAt(0); out += WIN[c] ?? (c >= 32 || c === 9 ? ch : '') } return out
  }
  const runContent = (content: string, resources: PdfDict | undefined, depth: number): string => {
    const fonts = dict(resources?.d.Font); const xobjects = dict(resources?.d.XObject)
    const lex = new Lexer(content); const stack: PdfVal[] = []; let out = ''; let font = { cmap: null as CMap | null, two: false }; let lastY: number | null = null; let lastX = 0
    // Horizontal moves: generators that place every glyph (Chrome/Skia) move by about one glyph advance. A space is
    // inserted only when the move is clearly wider than the text shown since the last move (estimated at 0.55 em/char).
    let size = 12; let shown = 0
    const newline = () => { if (out && !out.endsWith('\n')) out += '\n'; shown = 0 }
    const gap = (dx: number) => { if (dx - shown * size * 0.55 > size * 0.5 && !out.endsWith(' ') && !out.endsWith('\n') && out) out += ' '; shown = 0 }
    const emit = (text: string) => { out += text; shown += text.length }
    for (let guard = 0; guard < 2_000_000; guard++) {
      const t = lex.value(); if (t === undefined) break
      if (!(t && typeof t === 'object' && 'op' in t)) { stack.push(t as PdfVal); if (stack.length > 64) stack.shift(); continue }
      const op = t.op
      if (op === 'BI') { const end = content.indexOf('EI', lex.i); lex.i = end < 0 ? content.length : end + 2 }
      else if (op === 'Tf') { const name = stack[stack.length - 2]; const sz = stack.at(-1); if (typeof sz === 'number' && sz > 0) size = sz; font = fontInfo(isName(name) ? dict(fonts?.d[name.n]) : undefined) }
      else if (op === 'Tj' || op === "'" || op === '"') { if (op !== 'Tj') newline(); const s = stack.at(-1); if (s && typeof s === 'object' && 's' in s) emit(show(s.s, font)) }
      else if (op === 'TJ') { const arr = stack.at(-1); if (Array.isArray(arr)) for (const part of arr) { if (typeof part === 'number') { if (part < -180 && !out.endsWith(' ')) out += ' ' } else if (part && typeof part === 'object' && 's' in part) emit(show(part.s, font)) } }
      else if (op === 'Td' || op === 'TD') { const tx = stack.at(-2), ty = stack.at(-1); if (typeof ty === 'number' && Math.abs(ty) > 0.5) newline(); else gap(typeof tx === 'number' ? tx : size * 9) }
      else if (op === 'T*') newline()
      else if (op === 'Tm') { const y = stack.at(-1), x = stack.at(-2), a = stack.at(-6); if (typeof y === 'number' && typeof x === 'number') { const scale = typeof a === 'number' && Math.abs(a) > 1e-6 ? Math.abs(a) : 1; if (lastY !== null && Math.abs(y - lastY) > 0.5) newline(); else if (lastY !== null) gap((x - lastX) / scale); else if (out && !out.endsWith('\n') && !out.endsWith(' ')) out += ' '; lastY = y; lastX = x; shown = 0 } }
      else if (op === 'ET') { /* text objects often continue a line; positioning ops decide spacing */ }
      else if (op === 'Do' && depth < 3) {
        const name = stack.at(-1); const ref = isName(name) ? xobjects?.d[name.n] : undefined
        if (isRef(ref)) { const st = streams.get(ref.r); if (st && isName(st.dict.d.Subtype) && st.dict.d.Subtype.n === 'Form') { const inner = decode(ref.r); if (inner) { newline(); out += runContent(inner, dict(st.dict.d.Resources) ?? resources, depth + 1); newline() } } }
      }
      stack.length = 0
    }
    return out
  }
  const texts: string[] = []
  for (const page of pages) {
    const contents = get(page.d.Contents); const refs = Array.isArray(contents) ? contents : [page.d.Contents]
    const body = refs.map(r => isRef(r) ? decode(r.r) ?? '' : '').join('\n')
    texts.push(runContent(body, dict(page.d.Resources), 0))
  }
  return finish(texts.join('\n\n'), 'pdf', { pages: pages.length })
}

export function extractText(data: Uint8Array): Extracted {
  let text = new TextDecoder('utf-8', { fatal: false }).decode(data)
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (/\u0000/.test(text.slice(0, 2000))) throw new ExtractError('Tệp văn bản không hợp lệ (có vẻ là tệp nhị phân).')
  return finish(text, 'text')
}

export const KNOWLEDGE_FILE_TYPES = ['pdf', 'docx', 'xlsx', 'txt', 'md', 'csv'] as const
/** Extract by file extension, confirmed by content signature (a renamed file is rejected, not misread). */
export function extractDocument(fileName: string, data: Uint8Array): Extracted {
  const ext = (fileName.split('.').pop() ?? '').toLowerCase()
  const zip = data[0] === 0x50 && data[1] === 0x4b
  if (ext === 'pdf') return extractPdf(data)
  if (ext === 'docx') { if (!zip) throw new ExtractError('Tệp .docx không hợp lệ. Tệp .doc cũ: bạn lưu lại dạng .docx.'); return extractDocx(data) }
  if (ext === 'xlsx') { if (!zip) throw new ExtractError('Tệp .xlsx không hợp lệ. Tệp .xls cũ: bạn lưu lại dạng .xlsx.'); return extractXlsx(data) }
  if (ext === 'txt' || ext === 'md' || ext === 'csv') return extractText(data)
  throw new ExtractError('Chỉ nhận PDF, DOCX, XLSX, TXT, MD hoặc CSV.')
}
