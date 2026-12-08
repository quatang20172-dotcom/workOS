// Minimal document engine that keeps the original collection configs (access rules,
// field access, beforeChange hooks, defaults, relationships) working on Lovable Cloud.
// Server-only: uses the service-role client; every call still enforces collection access.
import { getBackendAdmin } from './local-backend.server'

export class APIError extends Error {
  status: number
  constructor(message: string, status = 500) {
    super(message)
    this.status = status
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Where = Record<string, any>
export type AccessArgs = { req: Req; id?: string; data?: any; doc?: any }
export type Access = (args: AccessArgs) => boolean | Where | Promise<boolean | Where>
export type FieldAccess = (args: { req: Req; data?: any; doc?: any; siblingData?: any; id?: string }) => boolean | Promise<boolean>
export type Field = {
  name: string
  type: string
  required?: boolean
  unique?: boolean
  index?: boolean
  hasMany?: boolean
  relationTo?: string
  defaultValue?: any
  fields?: Field[]
  options?: any[]
  access?: { create?: FieldAccess; read?: FieldAccess; update?: FieldAccess }
  [key: string]: any
}
export type Hook = (args: { data: any; operation: 'create' | 'update'; originalDoc?: any; req: Req }) => any
export type CollectionConfig = {
  slug: string
  auth?: boolean
  upload?: any
  access?: { create?: Access; read?: Access; update?: Access; delete?: Access }
  hooks?: { beforeChange?: Hook[]; afterChange?: any[]; afterDelete?: any[] }
  fields: Field[]
  [key: string]: any
}
export type GlobalConfig = { slug: string; access?: { read?: Access; update?: Access }; fields: Field[]; [key: string]: any }
export type Req = { user: any; context: Record<string, any>; payload: Payload }
export type File = { data: Uint8Array; mimetype: string; name: string; size: number }

type Opts = { user?: any; context?: Record<string, any>; overrideAccess?: boolean; depth?: number; req?: any }

const rel = (v: any) => (v && typeof v === 'object' && 'id' in v ? v.id : v)
const uid = () => crypto.randomUUID()

function getPath(doc: any, path: string) {
  return path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), doc)
}

function cmp(a: any, b: any) {
  return String(rel(a)) === String(rel(b))
}

export function matches(doc: any, where?: Where): boolean {
  if (!where) return true
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'and') {
      if (!(cond as Where[]).every((w) => matches(doc, w))) return false
      continue
    }
    if (key === 'or') {
      if (!(cond as Where[]).some((w) => matches(doc, w))) return false
      continue
    }
    const raw = getPath(doc, key)
    const values = Array.isArray(raw) ? raw : [raw]
    for (const [op, expected] of Object.entries(cond as Record<string, any>)) {
      let ok: boolean
      switch (op) {
        case 'equals': ok = Array.isArray(raw) ? values.some((v) => cmp(v, expected)) : expected === null ? raw == null : raw != null && cmp(raw, expected); break
        case 'not_equals': ok = !(raw != null && cmp(raw, expected)); break
        case 'in': ok = (expected as any[]).some((e) => values.some((v) => v != null && cmp(v, e))); break
        case 'not_in': ok = !(expected as any[]).some((e) => values.some((v) => v != null && cmp(v, e))); break
        case 'exists': ok = expected ? raw != null && raw !== '' : raw == null || raw === ''; break
        case 'greater_than': ok = raw != null && raw > expected; break
        case 'greater_than_equal': ok = raw != null && raw >= expected; break
        case 'less_than': ok = raw != null && raw < expected; break
        case 'less_than_equal': ok = raw != null && raw <= expected; break
        case 'like':
        case 'contains': ok = raw != null && String(raw).toLowerCase().includes(String(expected).toLowerCase()); break
        default: throw new APIError(`Unsupported operator ${op}`, 500)
      }
      if (!ok) return false
    }
  }
  return true
}

const PUSHDOWN_TYPES = new Set(['text', 'textarea', 'email', 'select', 'relationship', 'upload', 'date'])
/**
 * Column filters implied by `where`: top-level (or `and`-nested) `equals` on a non-empty string for a
 * declared scalar field. Arrays, `or`, dotted paths, hasMany fields, undeclared keys and non-string
 * values are left to the in-memory matcher, so the result is always a superset of the real matches.
 */
export function pushdownEqualities(c: CollectionConfig | undefined, where: Where): Array<[string, string]> {
  const out: Array<[string, string]> = []
  const visit = (w: Where) => {
    for (const [key, cond] of Object.entries(w ?? {})) {
      if (key === 'and') { if (Array.isArray(cond)) (cond as Where[]).forEach(visit); continue }
      if (key === 'or' || !cond || typeof cond !== 'object' || key.includes('.')) continue
      const expected = rel((cond as Record<string, unknown>).equals)
      if (typeof expected !== 'string' || !expected) continue
      if (key === 'id') { out.push(['id', expected]); continue }
      const field = c?.fields.find((f) => f.name === key)
      if (!field || field.hasMany || !PUSHDOWN_TYPES.has(field.type)) continue
      out.push([`data->>${key}`, expected])
    }
  }
  visit(where)
  return out
}

function sortDocs(docs: any[], sort?: string) {
  if (!sort) return docs
  const keys = sort.split(',').map((s) => s.trim()).filter(Boolean).map((s) => (s.startsWith('-') ? { k: s.slice(1), d: -1 } : { k: s, d: 1 }))
  return [...docs].sort((a, b) => {
    for (const { k, d } of keys) {
      const x = getPath(a, k), y = getPath(b, k)
      if (x === y) continue
      if (x == null) return 1
      if (y == null) return -1
      if (typeof x === 'boolean' || typeof y === 'boolean') return (Number(x) - Number(y)) * d
      return (x < y ? -1 : 1) * d
    }
    return 0
  })
}

export class Payload {
  collections: Record<string, CollectionConfig>
  globals: Record<string, GlobalConfig>
  constructor(collections: CollectionConfig[], globals: GlobalConfig[]) {
    this.collections = Object.fromEntries(collections.map((c) => [c.slug, c]))
    this.globals = Object.fromEntries(globals.map((g) => [g.slug, g]))
  }

  private cfg(slug: string) {
    const c = this.collections[slug]
    if (!c) throw new APIError(`Unknown collection ${slug}`, 500)
    return c
  }
  private req(o: Opts): Req {
    return { user: o.user ?? o.req?.user ?? null, context: { ...(o.req?.context ?? {}), ...(o.context ?? {}) }, payload: this }
  }

  private async loadAll(slug: string, where?: Where): Promise<any[]> {
    const db = await getBackendAdmin()
    const out: any[] = []
    // String equality conditions every match must satisfy are filtered in the database, so a lookup
    // by code/order/round no longer downloads and parses the whole collection. The full `where` is
    // still applied in memory afterwards; the database filter only narrows the candidate rows.
    const pushed = where ? pushdownEqualities(this.collections[slug], where) : []
    for (let from = 0; ; from += 1000) {
      let query = db.from('app_docs').select('id,data').eq('collection', slug)
      for (const [column, value] of pushed) query = query.eq(column, value)
      const { data, error } = await query.range(from, from + 999)
      if (error) throw new APIError(error.message, 500)
      out.push(...(data ?? []).map((r: any) => ({ ...(r.data as object), id: r.id })))
      if (!data || data.length < 1000) break
    }
    return out
  }
  private async loadOne(slug: string, id: string): Promise<any | null> {
    const db = await getBackendAdmin()
    const { data, error } = await db.from('app_docs').select('id,data').eq('collection', slug).eq('id', String(id)).maybeSingle()
    if (error) throw new APIError(error.message, 500)
    return data ? { ...(data.data as object), id: data.id } : null
  }
  private async save(slug: string, doc: any) {
    const db = await getBackendAdmin()
    const { id, ...data } = doc
    const { error } = await db.from('app_docs').upsert({ collection: slug, id: String(id), data, updated_at: new Date().toISOString() })
    if (error) throw new APIError(error.message, 500)
  }

  private async accessWhere(c: CollectionConfig, op: 'read' | 'update' | 'delete', req: Req, o: Opts): Promise<Where | false | true> {
    if (o.overrideAccess) return true
    const fn = c.access?.[op]
    if (!fn) return Boolean(req.user)
    const r = await fn({ req })
    return r === true ? true : r ? (r as Where) : false
  }

  private async readFields(fields: Field[], doc: any, req: Req, o: Opts, depth: number): Promise<any> {
    if (!doc) return doc
    const out: any = { ...doc }
    for (const f of fields) {
      if (!o.overrideAccess && f.access?.read && !(await f.access.read({ req, doc, siblingData: doc }))) {
        delete out[f.name]
        continue
      }
      if ((f.type === 'relationship' || f.type === 'upload') && depth > 0 && out[f.name] != null && f.relationTo) {
        const target = f.relationTo
        const one = async (v: any) => {
          try { return await this.findByID({ collection: target, id: rel(v), depth: depth - 1, user: req.user, context: req.context, overrideAccess: o.overrideAccess }) } catch { return rel(v) }
        }
        out[f.name] = f.hasMany && Array.isArray(out[f.name]) ? await Promise.all(out[f.name].map(one)) : await one(out[f.name])
      } else if (f.type === 'group' && f.fields && out[f.name]) {
        out[f.name] = await this.readFields(f.fields, out[f.name], req, o, depth)
      }
    }
    if (out.password !== undefined) delete out.password
    return out
  }

  async find(o: Opts & { collection: string; where?: Where; sort?: string; limit?: number; page?: number; pagination?: boolean }) {
    const c = this.cfg(o.collection)
    const req = this.req(o)
    const access = await this.accessWhere(c, 'read', req, o)
    if (access === false) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    let docs = (await this.loadAll(o.collection, o.where)).filter((d) => matches(d, o.where) && (access === true || matches(d, access)))
    docs = sortDocs(docs, o.sort ?? '-createdAt')
    const totalDocs = docs.length
    const limit = o.pagination === false || o.limit === 0 ? totalDocs : o.limit ?? 10
    const page = o.page ?? 1
    docs = docs.slice((page - 1) * limit, page * limit)
    const depth = o.depth ?? 2
    const out = await Promise.all(docs.map(async (d) => this.withUrl(c, await this.readFields(c.fields, d, req, o, depth))))
    return { docs: out as any, totalDocs, limit, page, totalPages: Math.max(1, Math.ceil(totalDocs / Math.max(1, limit))), hasNextPage: page * limit < totalDocs }
  }

  async count(o: Opts & { collection: string; where?: Where }) {
    const r = await this.find({ ...o, limit: 0, depth: 0 })
    return { totalDocs: r.totalDocs }
  }

  async findByID(o: Opts & { collection: string; id: string | number }) {
    const c = this.cfg(o.collection)
    const req = this.req(o)
    const access = await this.accessWhere(c, 'read', req, o)
    if (access === false) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    const doc = await this.loadOne(o.collection, String(o.id))
    if (!doc || (access !== true && !matches(doc, access))) throw new APIError('Not Found', 404)
    return this.withUrl(c, await this.readFields(c.fields, doc, req, o, o.depth ?? 2))
  }

  private async withUrl(c: CollectionConfig, doc: any) {
    if (c.upload && doc?.storagePath) doc.url = await this.signedUrl(doc.storagePath)
    return doc
  }

  private async applyFieldAccess(fields: Field[], data: any, op: 'create' | 'update', req: Req, original: any, o: Opts) {
    if (o.overrideAccess) return
    for (const f of fields) {
      const fn = f.access?.[op]
      if (fn && f.name in data && !(await fn({ req, data, doc: original, siblingData: data }))) delete data[f.name]
    }
  }

  private applyDefaults(fields: Field[], data: any) {
    for (const f of fields) {
      if (data[f.name] === undefined && f.defaultValue !== undefined) data[f.name] = typeof f.defaultValue === 'function' ? f.defaultValue() : structuredClone(f.defaultValue)
      if (f.type === 'group' && f.fields) {
        data[f.name] = data[f.name] ?? {}
        this.applyDefaults(f.fields, data[f.name])
      }
    }
  }

  private normalizeRelations(fields: Field[], data: any) {
    for (const f of fields) {
      if ((f.type === 'relationship' || f.type === 'upload') && data[f.name] != null) {
        data[f.name] = f.hasMany && Array.isArray(data[f.name]) ? data[f.name].map(rel).map(String) : String(rel(data[f.name]))
      }
    }
  }

  private async checkUnique(c: CollectionConfig, doc: any) {
    const uniques = c.fields.filter((f) => f.unique).map((f) => f.name)
    if (c.auth) uniques.push('email')
    if (!uniques.length) return
    const all = await this.loadAll(c.slug)
    for (const key of uniques) {
      if (doc[key] == null || doc[key] === '') continue
      if (all.some((d) => d.id !== doc.id && d[key] != null && String(rel(d[key])) === String(rel(doc[key])))) {
        throw new APIError(`The following field is invalid: ${key} (unique)`, 400)
      }
    }
  }

  private async storeUpload(c: CollectionConfig, id: string, file: File) {
    const db = await getBackendAdmin()
    const path = `${c.slug}/${id}/${file.name}`
    const { error } = await db.storage.from('app-media').upload(path, file.data, { contentType: file.mimetype, upsert: true })
    if (error) throw new APIError(error.message, 500)
    return { filename: file.name, mimeType: file.mimetype, filesize: file.size, storagePath: path }
  }

  async create(o: Opts & { collection: string; data: any; file?: File }) {
    const c = this.cfg(o.collection)
    const req = this.req(o)
    if (!o.overrideAccess) {
      const fn = c.access?.create
      const ok = fn ? await fn({ req, data: o.data }) : Boolean(req.user)
      if (!ok) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    }
    let data: any = structuredClone(o.data ?? {})
    const password: string | undefined = data.password
    delete data.password
    await this.applyFieldAccess(c.fields, data, 'create', req, undefined, o)
    this.applyDefaults(c.fields, data)
    for (const hook of c.hooks?.beforeChange ?? []) data = (await hook({ data, operation: 'create', req })) ?? data
    this.normalizeRelations(c.fields, data)
    let id: string = data.id ? String(data.id) : uid()
    if (c.auth) {
      const email = String(data.email ?? '').trim().toLowerCase()
      if (!email) throw new APIError('Email is required', 400)
      data.email = email
      await this.checkUnique(c, { ...data, id })
      if (!data.id) {
        if (!password) throw new APIError('Password is required', 400)
        const db = await getBackendAdmin()
        const { data: created, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: data.name } })
        if (error || !created.user) throw new APIError(error?.message ?? 'Không tạo được tài khoản (email unique).', 400)
        id = created.user.id
      }
    }
    const now = new Date().toISOString()
    const doc = { ...data, id, createdAt: data.createdAt ?? now, updatedAt: now }
    if (o.file && c.upload) Object.assign(doc, await this.storeUpload(c, id, o.file))
    await this.checkUnique(c, doc)
    await this.save(c.slug, doc)
    return this.readFields(c.fields, doc, req, o, o.depth ?? 2)
  }

  async update(o: Opts & { collection: string; id: string | number; data: any }) {
    const c = this.cfg(o.collection)
    const req = this.req(o)
    const original = await this.loadOne(c.slug, String(o.id))
    if (!original) throw new APIError('Not Found', 404)
    const access = await this.accessWhere(c, 'update', req, o)
    if (access === false || (access !== true && !matches(original, access))) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    let data: any = structuredClone(o.data ?? {})
    delete data.password
    delete data.id
    await this.applyFieldAccess(c.fields, data, 'update', req, original, o)
    for (const hook of c.hooks?.beforeChange ?? []) data = (await hook({ data, operation: 'update', originalDoc: original, req })) ?? data
    this.normalizeRelations(c.fields, data)
    const doc = { ...original, ...data, id: original.id, createdAt: original.createdAt, updatedAt: new Date().toISOString() }
    await this.checkUnique(c, doc)
    if (c.auth && doc.email !== original.email) {
      const db = await getBackendAdmin()
      const { error } = await db.auth.admin.updateUserById(original.id, { email: doc.email, email_confirm: true })
      if (error) throw new APIError(error.message, 400)
    }
    await this.save(c.slug, doc)
    return this.readFields(c.fields, doc, req, o, o.depth ?? 2)
  }

  async delete(o: Opts & { collection: string; id: string | number }) {
    const c = this.cfg(o.collection)
    const req = this.req(o)
    const original = await this.loadOne(c.slug, String(o.id))
    if (!original) throw new APIError('Not Found', 404)
    const access = await this.accessWhere(c, 'delete', req, o)
    if (access === false || (access !== true && !matches(original, access))) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    const db = await getBackendAdmin()
    await db.from('app_docs').delete().eq('collection', c.slug).eq('id', String(o.id))
    return original
  }

  async findGlobal(o: Opts & { slug: string }) {
    const g = this.globals[o.slug]
    const req = this.req(o)
    if (!o.overrideAccess && g.access?.read && !(await g.access.read({ req }))) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    const db = await getBackendAdmin()
    const { data } = await db.from('app_globals').select('data').eq('slug', o.slug).maybeSingle()
    const doc: any = { ...((data?.data as object) ?? {}) }
    this.applyDefaults(g.fields, doc)
    return doc
  }

  async updateGlobal(o: Opts & { slug: string; data: any }) {
    const g = this.globals[o.slug]
    const req = this.req(o)
    if (!o.overrideAccess && g.access?.update && !(await g.access.update({ req }))) throw new APIError('Bạn không có quyền thực hiện thao tác này.', 403)
    const current = await this.findGlobal({ ...o, overrideAccess: true })
    const doc = { ...current, ...o.data }
    const db = await getBackendAdmin()
    const { error } = await db.from('app_globals').upsert({ slug: o.slug, data: doc, updated_at: new Date().toISOString() })
    if (error) throw new APIError(error.message, 500)
    return doc
  }

  /** Bytes of a stored upload, read server-side only (never exposed to the browser). */
  async readUpload(storagePath: string, maxBytes = 10_000_000): Promise<Uint8Array> {
    const db = await getBackendAdmin()
    const { data, error } = await db.storage.from('app-media').download(storagePath)
    if (error || !data) throw new APIError('Không đọc được tệp đã lưu.', 500)
    const bytes = new Uint8Array(await (data as Blob).arrayBuffer())
    if (bytes.byteLength > maxBytes) throw new APIError('Tệp vượt giới hạn.', 413)
    return bytes
  }

  /** Signed URL for a stored upload (private bucket). */
  async signedUrl(storagePath: string, seconds = 3600, download?: string) {
    const db = await getBackendAdmin()
    const { data, error } = await db.storage.from('app-media').createSignedUrl(storagePath, seconds, download ? { download } : undefined)
    if (error) throw new APIError(error.message, 500)
    return data.signedUrl
  }
}
