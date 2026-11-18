import { appAuth } from '@/workos/lib/app-auth'

export type EditItem = { priority: 'cao' | 'trung bình' | 'thấp'; title: string; detail: string; area: string }
export type FeedbackResult = { ok: true; items: EditItem[] } | { ok: false; error: string }

const MAX_IMAGES = 4
const MAX_IMAGE_CHARS = 6_000_000

const schema = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['priority', 'title', 'detail', 'area'], properties: {
    priority: { type: 'string', enum: ['cao', 'trung bình', 'thấp'] },
    title: { type: 'string' }, detail: { type: 'string' }, area: { type: 'string' },
  } } } },
}

/** Turn customer feedback text + screenshots into a prioritized edit list via Lovable AI Gateway. */
export async function prioritizeFeedback(input: { text: string; images: string[]; context?: string }): Promise<FeedbackResult> {
  const user = await appAuth.currentUser()
  if (!user) return { ok: false, error: 'Vui lòng đăng nhập.' }
  const text = String(input?.text ?? '').slice(0, 8000).trim()
  const images = (Array.isArray(input?.images) ? input.images : []).filter((s) => typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(s) && s.length <= MAX_IMAGE_CHARS).slice(0, MAX_IMAGES)
  if (!text && images.length === 0) return { ok: false, error: 'Hãy nhập góp ý hoặc tải ít nhất một ảnh.' }
  const apiKey = process.env['LOVABLE_API_KEY'] || process.env['OPENAI_API_KEY'] || process.env['AI_API_KEY']
  if (!apiKey) return { ok: false, error: 'Chưa cấu hình AI.' }
  const isLovable = Boolean(process.env['LOVABLE_API_KEY'])
  const baseURL = process.env['AI_GATEWAY_URL'] || process.env['OPENAI_BASE_URL'] || (isLovable ? 'https://ai.gateway.lovable.dev/v1' : 'https://api.openai.com/v1')
  const model = process.env['AI_MODEL'] || (isLovable ? 'openai/gpt-6-astra' : 'gpt-4o-mini')

  const content: Record<string, unknown>[] = [{ type: 'input_text', text: `Bối cảnh: ${String(input?.context ?? '').slice(0, 500)}\n\nGóp ý của khách hàng:\n${text || '(không có chữ, chỉ có ảnh)'}` }]
  for (const url of images) content.push({ type: 'input_image', image_url: url })

  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (isLovable) {
    headers['Lovable-API-Key'] = apiKey
    headers['X-Lovable-AIG-SDK'] = 'fetch'
  }

  const res = await fetch(`${baseURL.replace(/\/+$/, '')}/responses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model, stream: true, store: false,
      reasoning: { effort: 'low' },
      instructions: 'Bạn là trưởng nhóm thiết kế. Đọc góp ý và ảnh chụp màn hình của khách, gộp các ý trùng, tách thành các đầu việc chỉnh sửa cụ thể, có thể làm được. Sắp xếp theo mức ưu tiên (cao trước: lỗi sai, nội dung sai, thứ chặn duyệt; thấp: tinh chỉnh thẩm mỹ). "area" là vị trí trên thiết kế. Viết bằng tiếng Việt, ngắn gọn.',
      input: [{ role: 'user', content }],
      text: { format: { type: 'json_schema', name: 'edit_list', strict: true, schema } },
    }),
  })
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => '')
    console.error('[aiFeedback] gateway', res.status, body.slice(0, 500))
    if (res.status === 429) return { ok: false, error: 'AI đang bận, vui lòng thử lại sau ít phút.' }
    if (res.status === 402) return { ok: false, error: 'Studio đã hết lượt dùng AI.' }
    return { ok: false, error: 'Không tạo được danh sách chỉnh sửa.' }
  }

  const reader = res.body.getReader(); const dec = new TextDecoder()
  let buf = '', out = '', refused = false
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, i); buf = buf.slice(i + 2)
      for (const line of frame.split('\n')) {
        if (!line.startsWith('data:')) continue
        const d = line.slice(5).trim(); if (!d || d === '[DONE]') continue
        try {
          const ev = JSON.parse(d)
          if (ev.type === 'response.output_text.delta') out += ev.delta
          else if (ev.type === 'response.refusal.delta' || ev.type === 'response.failed') refused = true
        } catch { /* partial */ }
      }
    }
  }
  if (refused || !out) return { ok: false, error: 'AI không xử lý được góp ý này.' }
  try {
    const order = { cao: 0, 'trung bình': 1, 'thấp': 2 } as const
    const items = (JSON.parse(out).items as EditItem[]).sort((a, b) => order[a.priority] - order[b.priority])
    return { ok: true, items }
  } catch { return { ok: false, error: 'Kết quả AI không hợp lệ.' } }
}
