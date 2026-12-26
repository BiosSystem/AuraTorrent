import { beforeEach, describe, expect, it } from 'vitest'
import { AURA_THEME_STORAGE_KEY, DEFAULT_AURA_THEME, loadAuraTheme, parseAuraThemeJson, resetAuraTheme, sanitizeAuraTheme, saveAuraTheme } from './auraTheme'

describe('auraTheme helper', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns defaults when storage is empty or malformed', () => {
    expect(loadAuraTheme()).toEqual(DEFAULT_AURA_THEME)
    localStorage.setItem(AURA_THEME_STORAGE_KEY, '{bad json')
    expect(loadAuraTheme()).toEqual(DEFAULT_AURA_THEME)
  })

  it('sanitizes out-of-range blur/glow and invalid accent colors', () => {
    expect(sanitizeAuraTheme({ accent: 'javascript:alert(1)', blur: 999, glow: -20 })).toEqual({
      accent: DEFAULT_AURA_THEME.accent,
      blur: 40,
      glow: 0,
    })
  })

  it('saves, loads, and resets theme config cleanly', () => {
    const saved = saveAuraTheme({ accent: '#00d4ff', blur: 12, glow: 75 })
    expect(saved).toEqual({ accent: '#00d4ff', blur: 12, glow: 75 })
    expect(loadAuraTheme()).toEqual({ accent: '#00d4ff', blur: 12, glow: 75 })
    expect(document.documentElement.style.getPropertyValue('--aura-accent')).toBe('#00d4ff')
    expect(document.documentElement.style.getPropertyValue('--aura-blur')).toBe('12px')

    const reset = resetAuraTheme()
    expect(reset).toEqual(DEFAULT_AURA_THEME)
    expect(localStorage.getItem(AURA_THEME_STORAGE_KEY)).toBeNull()
  })

  it('parses valid JSON and rejects invalid JSON', () => {
    expect(parseAuraThemeJson('{"accent":"#ff00aa","blur":8,"glow":40}')).toEqual({
      accent: '#ff00aa',
      blur: 8,
      glow: 40,
    })
    expect(parseAuraThemeJson('not-json')).toBeNull()
  })
})
