import { describe, expect, it } from 'vitest'
import { foodEmoji } from './foodEmoji'

const at = (h: number) => new Date(2026, 11, 29, h).getTime()

describe('foodEmoji', () => {
  it('picks a picture from what the name says', () => {
    expect(foodEmoji('Chicken biryani', at(13))).toBe('🍛')
    expect(foodEmoji('Two dosa with sambar', at(8))).toBe('🥞')
    expect(foodEmoji('Idli (3) with chutney', at(8))).toBe('🍘')
    expect(foodEmoji('Oats with banana', at(8))).toBe('🥣')
    expect(foodEmoji('Veg pizza (2 slices)', at(19))).toBe('🍕')
    expect(foodEmoji('Masala chai', at(16))).toBe('🍵')
    expect(foodEmoji('Paneer wrap', at(13))).toBe('🌯')
  })
  it('does not mistake a word for part of another', () => {
    expect(foodEmoji('Steamed rice', at(13))).toBe('🍚')
    expect(foodEmoji('Matcha', at(10))).not.toBe('🍵')
  })
  it('falls back to the part of the day when the name says nothing', () => {
    expect(foodEmoji('Thing', at(8))).toBe('🍳')
    expect(foodEmoji('Thing', at(13))).toBe('🍛')
    expect(foodEmoji('Thing', at(16))).toBe('🍪')
    expect(foodEmoji('Thing', at(20))).toBe('🍽️')
  })
})
