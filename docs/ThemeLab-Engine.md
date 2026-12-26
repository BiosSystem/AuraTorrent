# ThemeLab Engine

The ThemeLab Engine (`src/helpers/auraTheme.ts` + `src/components/Dialogs/ThemeLabDialog.vue`) is AuraTorrent's live CSS customization engine.

## How It Works

ThemeLab updates three CSS custom properties on `:root` (`document.documentElement.style`), which are consumed by `src/styles/styles.scss`:
- `--aura-accent` — Accent hex color used for glass borders and glow accents.
- `--aura-blur` — Glassmorphism `backdrop-filter: blur(...)` radius (`0px`–`40px`).
- `--aura-glow` — Ambient neon glow intensity (`0%`–`100%`).

## State Persistence, Import & Export

- Saved configurations persist in `localStorage` under `aura_custom_theme` and are automatically hydrated on startup in `src/App.vue`.
- All loaded and imported JSON payloads are sanitized (valid hex accent, clamped blur and glow ranges).
- Use **Export** to download `aura-theme.json`, **Import** to load a shared JSON file, and **Reset** to restore BiosSystem defaults.
