import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useCardDrag } from './useCardDrag'

describe('useCardDrag', () => {
  let wrapper, api, onDrop
  const fire = (type, x, y) => window.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y }))
  const press = (extra = {}) => api.start({ pointerType: 'mouse', button: 0, clientX: 10, clientY: 300, target: document.body, ...extra }, 'card')

  beforeEach(() => {
    onDrop = vi.fn()
    wrapper = mount({ setup: () => { api = useCardDrag({ isOver: (x) => x > 100, onDrop }) }, render: () => null })
  })
  afterEach(() => wrapper.unmount())

  it('drops the card where it is released', () => {
    press()
    fire('pointermove', 150, 300)
    expect(api.drag.value).toMatchObject({ item: 'card', over: true })
    fire('pointerup', 150, 300)
    expect(onDrop).toHaveBeenCalledWith('card', { x: 150, y: 300 })
    expect(api.drag.value).toBeNull()
  })

  it('ignores a click, a drop outside and Escape', () => {
    press()
    fire('pointermove', 12, 301)
    fire('pointerup', 12, 301)
    press()
    fire('pointermove', 60, 300)
    fire('pointerup', 60, 300)
    press()
    fire('pointermove', 150, 300)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    fire('pointerup', 150, 300)
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('leaves touch to scrolling', () => {
    press({ pointerType: 'touch' })
    fire('pointermove', 150, 300)
    expect(api.drag.value).toBeNull()
  })
})
