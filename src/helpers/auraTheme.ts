export interface AuraThemeConfig {
  accent: string
  blur: number
  glow: number
}

export const AURA_THEME_STORAGE_KEY = 'aura_custom_theme'

export const DEFAULT_AURA_THEME: AuraThemeConfig = {
  accent: '#00ff72',
  blur: 16,
  glow: 50,
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

export function sanitizeAuraTheme(raw: unknown): AuraThemeConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AURA_THEME }
  }
  const obj = raw as Record<string, unknown>
  const accent = typeof obj.accent === 'string' && HEX_COLOR_RE.test(obj.accent) ? obj.accent : DEFAULT_AURA_THEME.accent
  const blur = typeof obj.blur === 'number' && Number.isFinite(obj.blur) ? Math.min(40, Math.max(0, Math.round(obj.blur))) : DEFAULT_AURA_THEME.blur
  const glow = typeof obj.glow === 'number' && Number.isFinite(obj.glow) ? Math.min(100, Math.max(0, Math.round(obj.glow))) : DEFAULT_AURA_THEME.glow
  return { accent, blur, glow }
}

export function loadAuraTheme(): AuraThemeConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_AURA_THEME }
  const saved = localStorage.getItem(AURA_THEME_STORAGE_KEY)
  if (!saved) return { ...DEFAULT_AURA_THEME }
  try {
    return sanitizeAuraTheme(JSON.parse(saved))
  } catch {
    return { ...DEFAULT_AURA_THEME }
  }
}

export function applyAuraTheme(config: AuraThemeConfig): void {
  if (typeof document === 'undefined') return
  const safe = sanitizeAuraTheme(config)
  document.documentElement.style.setProperty('--aura-accent', safe.accent)
  document.documentElement.style.setProperty('--aura-blur', `${safe.blur}px`)
  document.documentElement.style.setProperty('--aura-glow', `${safe.glow}%`)
}

export function saveAuraTheme(config: AuraThemeConfig): AuraThemeConfig {
  const safe = sanitizeAuraTheme(config)
  applyAuraTheme(safe)
  if (typeof window !== 'undefined') {
    localStorage.setItem(AURA_THEME_STORAGE_KEY, JSON.stringify(safe))
  }
  return safe
}

export function resetAuraTheme(): AuraThemeConfig {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(AURA_THEME_STORAGE_KEY)
  }
  applyAuraTheme(DEFAULT_AURA_THEME)
  return { ...DEFAULT_AURA_THEME }
}

export function parseAuraThemeJson(jsonText: string): AuraThemeConfig | null {
  try {
    const parsed: unknown = JSON.parse(jsonText)
    if (!parsed || typeof parsed !== 'object') return null
    return sanitizeAuraTheme(parsed)
  } catch {
    return null
  }
}
