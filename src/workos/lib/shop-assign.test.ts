import { describe, expect, it } from 'vitest'
import { nextAssignee, type Lead, type ShopMember } from './modules'

const m = (id: string, active = true): ShopMember => ({ id, name: id, email: `${id}@x.vn`, active, createdAt: '' })
const lead = (assignee: string, status: Lead['status'] = 'new'): Lead => ({ id: Math.random().toString(), name: 'A', phone: '0900000000', need: 'x', consentAt: '', status, note: '', createdAt: '', assignee })

describe('nextAssignee', () => {
  it('returns nobody when no active staff', () => { expect(nextAssignee([m('a', false)], [])).toBeUndefined() })
  it('gives the lead to the active member with fewest new leads', () => { expect(nextAssignee([m('a'), m('b')], [lead('a')])).toBe('b') })
  it('ignores already-contacted leads when counting load', () => { expect(nextAssignee([m('a'), m('b')], [lead('a', 'won'), lead('b')])).toBe('a') })
  it('skips disabled members', () => { expect(nextAssignee([m('a', false), m('b')], [lead('b'), lead('b')])).toBe('b') })
})
