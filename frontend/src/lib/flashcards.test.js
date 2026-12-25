import { describe, expect, it } from 'vitest'
import { daysUntil, FORGOT, inDays, isDue, nextInterval, REMEMBERED, shuffled, statusOf } from './flashcards'

describe('flashcards', () => {
  it('matches the intervals the database will set', () => {
    const card = (repetition, interval_days = 1, ease_factor = 2.5) => ({ repetition, interval_days, ease_factor })
    expect(nextInterval(card(0), REMEMBERED)).toBe(1)
    expect(nextInterval(card(1), REMEMBERED)).toBe(6)
    expect(nextInterval(card(2, 6, 2.7), REMEMBERED)).toBe(16)
    expect(nextInterval(card(5, 90), FORGOT)).toBe(1)
  })

  it('treats today and earlier as due', () => {
    expect(isDue({ next_review_date: '2026-12-25' }, '2026-12-25')).toBe(true)
    expect(isDue({ next_review_date: '2026-12-26' }, '2026-12-25')).toBe(false)
    expect(isDue({ next_review_date: null }, '2026-12-25')).toBe(true)
  })

  it('describes dates by how far away they are', () => {
    expect(daysUntil('2027-01-01', '2026-12-25')).toBe(7)
    expect([-3, 0, 1, 7].map(inDays)).toEqual(['今天', '今天', '明天', '7 天後'])
  })

  it('shuffles a copy without losing cards', () => {
    const list = [1, 2, 3, 4, 5]
    expect([...shuffled(list)].sort()).toEqual(list)
    expect(list).toEqual([1, 2, 3, 4, 5])
  })

  it('counts new cards as learning', () => {
    expect(statusOf({ status: 'new' })).toBe('learning')
    expect(statusOf({ status: 'mastered' })).toBe('mastered')
  })
})
