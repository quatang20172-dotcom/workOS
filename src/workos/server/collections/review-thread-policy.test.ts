import { expect, it } from 'vitest'
import { reviewReadPosition, reviewUnread } from './review-thread-policy'
import { checkedReviewMentions, reviewParticipants } from './review-mention-policy'
it('keeps read counts per reader and leaves later replies unread', () => {
  expect(reviewUnread([1, 2, 3], { a: 2 }, 'a')).toBe(1)
  expect(reviewUnread([1, 2, 3], { a: 2 }, 'b')).toBe(3)
  expect(reviewReadPosition([1, 2], 10)).toBe(2)
  expect(() => reviewReadPosition([], -1)).toThrow()
})
it('rejects foreign mentions and excludes inactive or unprivileged profiles', () => {
  const people = reviewParticipants([{ id: 'c', role: 'customer' }, { id: 's', role: 'specialist' }, { id: 'x', role: 'customer' }, { id: 'off', role: 'admin', active: false }], 'c')
  expect(people.map(p => p.id)).toEqual(['c', 's'])
  expect(checkedReviewMentions(['s', 's'], people)).toEqual(['s'])
  expect(() => checkedReviewMentions(['x'], people)).toThrow()
})
