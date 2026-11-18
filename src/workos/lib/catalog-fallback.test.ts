import { expect, it } from 'vitest'
import { findService, qcChecksFor } from '../legacy/lib/catalog'

it('preserves a retired custom service identity without substituting a built-in service', () => {
  expect(findService('retired-custom-service').code).toBe('retired-custom-service')
  expect(findService('retired-custom-service').deliverables).toEqual([])
  expect(qcChecksFor('retired-custom-service').length).toBe(4)
})