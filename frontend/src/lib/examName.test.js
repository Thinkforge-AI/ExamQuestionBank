import { describe, expect, it } from 'vitest'
import { COVERS } from './examCover'
import { examPhoto } from './examName'

describe('examPhoto', () => {
  it('recognises a law subject when the category says nothing', () => {
    expect(examPhoto('各類科 綜合法學(一)')).toBe(COVERS['law-1'])
  })

  it('does not take 法規 of tour leaders and guides for law', () => {
    expect(examPhoto('華語領隊人員 領隊執業法規')).toBe(COVERS['leader-1'])
    expect(examPhoto('華語導遊人員 導遊執業法規')).toBe(COVERS['guide-1'])
  })

  it('has no photo for an unknown category', () => {
    expect(examPhoto('')).toBeUndefined()
  })
})
