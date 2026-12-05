import { expect, it } from 'vitest'
import { JOB_TABS, jobHref, resolveJobTab } from './job-detail'

it('defaults missing and invalid tabs to overview', () => {
  expect(jobHref('AIS-1')).toBe('#/admin/viec/AIS-1')
  expect(resolveJobTab()).toBe('tong-quan')
  expect(resolveJobTab('invalid')).toBe('tong-quan')
  expect(JOB_TABS).toHaveLength(6)
  for (const tab of JOB_TABS) expect(resolveJobTab(tab.slug)).toBe(tab.slug)
})
