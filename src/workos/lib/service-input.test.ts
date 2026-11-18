import { expect, it } from 'vitest'
import { createServiceInput, serviceOptionsInput } from './service-input'
import { price } from '../legacy/lib/pricing'

const service = { code: 'seo-bai-viet', name: 'Bài viết SEO', shortName: 'SEO', description: 'Viết bài theo brief', basePrice: 500000, rushSurcharge: 100000, includedRevisions: 2, slaDays: 3, active: true, deliverables: [{ label: 'Bài viết' }], options: [{ code: 'extra', label: 'Thêm bài', price: 200000 }] }
it('accepts custom codes and calculates prices without remapping the service', () => {
  const valid = createServiceInput.parse(service)
  expect(valid.code).toBe('seo-bai-viet')
  expect(price({ service: valid, optionCodes: ['extra'], rush: true }).total).toBe(800000)
})
it('requires the existing minimum price of 100000 dong', () => {
  expect(createServiceInput.safeParse({ ...service, basePrice: 99999 }).success).toBe(false)
  expect(createServiceInput.safeParse({ ...service, basePrice: 100000 }).success).toBe(true)
})
it('supports adding/removing options but rejects duplicate option codes', () => {
  expect(serviceOptionsInput.safeParse([]).success).toBe(true)
  expect(serviceOptionsInput.safeParse([service.options[0], service.options[0]]).success).toBe(false)
})