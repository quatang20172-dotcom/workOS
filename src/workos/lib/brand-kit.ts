import { z } from 'zod'

const text = (max: number) => z.string().trim().max(max)
const id = z.string().min(1).max(100)
const words = z.array(z.object({ text: text(100).min(1) })).max(30)
export const brandKitInput = z.object({
  customer: id, name: text(160).min(1), isDefault: z.boolean().default(false),
  logos: z.array(z.object({ media: id, variant: z.enum(['primary', 'secondary', 'icon', 'mono']), onDark: z.boolean().default(false) })).max(12).default([]),
  colors: z.array(z.object({ name: text(80), hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/), role: z.enum(['primary', 'secondary', 'accent', 'background', 'text']) })).max(20).default([]),
  fonts: z.array(z.object({ family: text(100).min(1), usage: z.enum(['heading', 'body']), fallback: text(160) })).max(10).default([]),
  voice: z.object({ tone: text(600).default(''), audience: text(400).default(''), doWords: words.default([]), avoidWords: words.default([]), samplePhrases: words.default([]) }).default({ tone: '', audience: '', doWords: [], avoidWords: [], samplePhrases: [] }),
  rules: z.array(z.object({ kind: z.enum(['do', 'dont']), text: text(300).min(1) })).max(30).default([]),
  references: z.array(z.object({ media: id.optional(), url: z.string().url().max(2000).refine(v => /^https:\/\//i.test(v)).optional(), note: text(300).default('') }).refine(v => Boolean(v.media || v.url))).max(20).default([]),
  industry: text(120).default(''), market: text(120).default(''), status: z.enum(['draft', 'active']).default('draft'),
}).strict()
export type BrandKitData = z.infer<typeof brandKitInput>
export type BrandKit = BrandKitData & { id: string; archived?: boolean; updatedBy?: string }

// Keep ordering deterministic. Signed URLs are supplied separately and never persisted here.
export function formatBrandDigest(kit: BrandKitData, logoUrls: string[] = [], maxLength = 1500): string {
  const lines = [kit.name,
    `Màu: ${kit.colors.map(c => `${c.role} ${c.hex}`).join(', ')}`,
    `Font: ${kit.fonts.map(f => `${f.usage}: ${f.family} (${f.fallback})`).join(', ')}`,
    `Logo mô tả: ${kit.logos.map(l => `${l.variant}, ${l.onDark ? 'trên nền tối' : 'trên nền sáng'}`).join('; ') || 'Chưa có logo'}`,
    `Giọng văn: ${kit.voice.tone}`, `Đối tượng: ${kit.voice.audience}`,
    `Nên dùng: ${kit.voice.doWords.map(w => w.text).join(', ')}`,
    `Từ cấm: ${kit.voice.avoidWords.map(w => w.text).join(', ')}`,
    `Câu mẫu: ${kit.voice.samplePhrases.map(w => w.text).join('; ')}`,
    ...kit.rules.map(r => `${r.kind === 'do' ? 'Nên' : 'Không'}: ${r.text}`),
  ]
  const logos = logoUrls.length ? `\nLogo: ${logoUrls.join(' ')}` : ''
  // Do not cut a signed URL in half.
  const suffix = logos.length <= 900 ? logos : ''
  return lines.join('\n').slice(0, Math.max(0, maxLength - suffix.length)) + suffix
}

// Partner work receives only design guidance, never customer IDs or profile contacts.
const withoutContact = (value: string) => value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+84|0)(?:[\s.()-]*\d){9,10}/gi, '[ẩn liên hệ]')
export function partnerBrandView(kit: BrandKitData, logos: { variant: BrandKitData['logos'][number]['variant']; onDark: boolean; url: string }[] = []) {
  return {
    logos,
    colors: kit.colors.map(c => ({ hex: c.hex, role: c.role })),
    fonts: kit.fonts.map(f => ({ family: withoutContact(f.family), usage: f.usage, fallback: withoutContact(f.fallback) })),
    tone: withoutContact(kit.voice.tone),
    avoidWords: kit.voice.avoidWords.map(w => withoutContact(w.text)),
    rules: kit.rules.map(r => ({ kind: r.kind, text: withoutContact(r.text) })),
  }
}
export type PartnerBrandView = ReturnType<typeof partnerBrandView>
