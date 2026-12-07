import { expect, it } from 'vitest'
import { JOB_TABS, jobHref, primaryJobAction, resolveJobTab, routeJobTab, withParam } from './job-detail'
import { MANUAL_DEPOSIT_DONE, MANUAL_DEPOSIT_HINT } from './admin-presentation'
import { orderStatus } from './status'

it('defaults missing and invalid tabs to overview', () => {
  expect(jobHref('AIS-1')).toBe('#/admin/viec/AIS-1')
  expect(resolveJobTab()).toBe('tong-quan')
  expect(resolveJobTab('invalid')).toBe('tong-quan')
  expect(JOB_TABS).toHaveLength(6)
  for (const tab of JOB_TABS) expect(resolveJobTab(tab.slug)).toBe(tab.slug)
})

it('links tabs with ?tab= and still reads the old path form', () => {
  expect(jobHref('AIS-1', 'duyet')).toBe('#/admin/viec/AIS-1?tab=duyet')
  expect(jobHref('AIS-1', 'tong-quan')).toBe('#/admin/viec/AIS-1')
  expect(routeJobTab(undefined, '#/admin/viec/AIS-1?tab=tep')).toBe('tep')
  expect(routeJobTab('duyet', '#/admin/viec/AIS-1/duyet?tab=tep')).toBe('duyet')
  expect(routeJobTab(undefined, '#/admin/viec/AIS-1')).toBeUndefined()
  expect(withParam(jobHref('AIS-1', 'nhat-ky'), 'event', 'e 1')).toBe('#/admin/viec/AIS-1?tab=nhat-ky&event=e%201')
  expect(withParam(jobHref('AIS-1'), 'event', 'x')).toBe('#/admin/viec/AIS-1?event=x')
})

const all = { readWork: true, manageWork: true, manageFinance: true }
const base = { status: 'active', job: 'running' as const, reviewer: 's1', paid: 0, price: { depositAmount: 100 } }
it('picks one primary action for the job state', () => {
  expect(primaryJobAction({ ...base, status: 'awaiting_deposit', job: 'queued' }, all).id).toBe('deposit')
  expect(primaryJobAction({ ...base, status: 'awaiting_deposit', job: 'queued' }, { ...all, manageFinance: false }).id).toBe('payments')
  expect(primaryJobAction({ ...base, reviewer: '' }, all)).toMatchObject({ id: 'assign', anchor: 'job-assign' })
  expect(primaryJobAction({ ...base, job: 'client_review' }, all)).toMatchObject({ id: 'review', tab: 'duyet' })
  expect(primaryJobAction({ ...base, job: 'input_required' }, all).id).toBe('answer')
  expect(primaryJobAction(base, all)).toMatchObject({ id: 'ai', anchor: 'job-ai' })
  expect(primaryJobAction(base, { readWork: true, manageWork: false, manageFinance: false }).id).toBe('payments')
  expect(primaryJobAction({ ...base, status: 'completed', job: 'completed' }, all).id).toBe('files')
})

it('manual-deposit copy names the status the job really shows after the deposit', () => {
  const after = orderStatus({ status: 'active', job: 'queued' }).label
  expect(MANUAL_DEPOSIT_HINT).toContain(`“${after}”`)
  expect(MANUAL_DEPOSIT_DONE).toContain(`“${after}”`)
  expect(MANUAL_DEPOSIT_HINT).not.toMatch(/Đang làm/)
})
