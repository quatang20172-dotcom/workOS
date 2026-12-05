import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { briefFieldTypes, type BriefForm } from '@/workos/lib/brief-form'
vi.mock('@/workos/actions/brief', () => ({ uploadBriefMedia: vi.fn(), getBriefMediaUrl: vi.fn() }))
import { BriefFields } from './BriefFields'
afterEach(cleanup)

it.each(briefFieldTypes)('connects help and error descriptions to every %s control', type => {
  const form: BriefForm = { version: 1, fields: [{ key: 'field', label: 'Câu hỏi', type, required: true, help: 'Hướng dẫn cho bạn', options: [{ value: 'one', label: 'Một' }] }] }
  const { container, rerender } = render(<BriefFields form={form} answers={{}} onChange={vi.fn()} errors={{ field: 'Bạn hãy kiểm tra' }} customer="c1" />)
  for (const control of container.querySelectorAll('input, textarea, select, fieldset')) {
    expect(control.getAttribute('aria-invalid')).toBe('true')
    const descriptions = control.getAttribute('aria-describedby')!.split(' ').map(id => document.getElementById(id)?.textContent)
    expect(descriptions).toEqual(['Hướng dẫn cho bạn', 'Bạn hãy kiểm tra'])
  }
  rerender(<BriefFields form={{ ...form, fields: form.fields.map(f => ({ ...f, help: undefined })) }} answers={{}} onChange={vi.fn()} customer="c1" />)
  for (const control of container.querySelectorAll('input, textarea, select, fieldset')) {
    expect(control.hasAttribute('aria-describedby')).toBe(false)
    expect(control.getAttribute('aria-invalid')).toBe('false')
  }
})
