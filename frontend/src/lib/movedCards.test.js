import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dateAfterRemoval, rememberDates } from './movedCards'

describe('movedCards', () => {
  beforeEach(() => {
    const store = {}
    vi.stubGlobal('localStorage', { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = value } })
    vi.useFakeTimers({ now: new Date('2026-12-31T05:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sends a shuffled-in card back to its own date and a due card to tomorrow', () => {
    rememberDates(new Map([[1, '2027-01-09']]))
    rememberDates(new Map([[2, '2027-01-20']]))
    expect([1, 2, 3].map(dateAfterRemoval)).toEqual(['2027-01-09', '2027-01-20', '2027-01-01'])
  })

  it('forgets the dates the next day', () => {
    rememberDates(new Map([[1, '2027-01-09']]))
    vi.setSystemTime(new Date('2027-01-01T05:00:00Z'))
    expect(dateAfterRemoval(1)).toBe('2027-01-02')
  })
})
