# AuraTorrent Developer Wiki

Welcome to the **AuraTorrent Developer Wiki**. This section provides technical insights, architectural breakdowns, and feature guides for developers, contributors, and power users.

## 📚 Table of Contents

- **[Execution Architecture](Architecture.md)**: Deep dive into the Vue 3 + Vuetify 4 + Vite 8 frontend, decoupled Pinia stores, Easy Mode Smart Summary engine, bundle-diet architecture (2D canvas + SVG sparklines), and qBittorrent 4.4–5.3 API integration.
- **[ThemeLab CSS Customization Engine](ThemeLab-Engine.md)**: How the live CSS custom property editor (`--aura-accent`, `--aura-blur`, `--aura-glow`) applies glassmorphism, sanitizes JSON imports/exports, and persists across reloads.
- **[Bandwidth Scheduler Matrix](Bandwidth-Scheduler.md)**: How the 7×24 Mon–Sun heatmap grid evaluates the current hour every 60 seconds to enforce Normal, Alternative Speed Limits, or Pause All modes.

## 🚀 Getting Started for Developers

- See the **Developer Setup** section in [README.md](../README.md) and workflow rules in [CONTRIBUTING.md](../CONTRIBUTING.md).
- Run `npm run lint`, `npm test` (392 Vitest unit tests across 31 files), `python -m pytest bot/tests -v` (15 AuraBot tests), and `npm run build` before opening a pull request.

## 🔒 Security Posture

AuraTorrent enforces strict web security boundaries (CSP, COOP/CORP, session-scoped API keys, logout cache purge, DOMPurify `noopener` enforcement, `auratorrent_*` storage isolation, and rate-limited AuraBot commands). Read [SECURITY.md](../SECURITY.md) before modifying auth, API, or PWA code.
