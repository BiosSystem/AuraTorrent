# Execution Architecture

AuraTorrent is built on a modern, reactive frontend stack designed for speed, low overhead, and deep integration with the qBittorrent 4.4–5.3 Web API.

## Frontend Stack

- **Framework**: Vue 3 (Composition API) + Vuetify 4
- **Build Tool**: Vite 8 (Rolldown minifier + `vite-plugin-pwa`)
- **State Management**: Decoupled Pinia stores (`maindataStore` broadcasts incremental sync payloads to `torrents`, `categories`, `tags`, `trackers`, `navbar`, and `dashboard`)
- **Styling**: SCSS + ThemeLab CSS Custom Properties (`--aura-accent`, `--aura-blur`, `--aura-glow`)

## Core Modules & Engines

1. **ThemeLab (`src/helpers/auraTheme.ts`)**: Sanitizes, applies, imports/exports, and persists CSS variables in `localStorage` (`aura_custom_theme`), hydrated automatically on startup in `src/App.vue`.
2. **Bandwidth Scheduler (`src/helpers/bandwidthScheduler.ts` + `src/composables/BandwidthScheduler.ts`)**: Evaluates the 7×24 Mon–Sun matrix every 60 seconds when enabled and authenticated, toggling Alternative Speed Limits or stopping the running torrents and later resuming the same ones.
3. **Multi-Client Seedbox & VPS Adapter (`src/helpers/daemons.ts` + `src/services/qbit/MultiClientAdapter.ts`)**: Persists custom server endpoints (`auratorrent_daemons`), supports qBittorrent 5.2+ session-scoped `Authorization: Bearer` API keys, and translates Transmission RPC, Deluge Web JSON-RPC, and Flood/rTorrent REST (including maindata, actions, files, trackers, properties, and peers) into AuraTorrent's `IProvider` contract.
4. **Global Command Palette (`src/components/Core/CommandPalette.vue`)**: Indexes live torrents, quick actions, and Settings deep-links behind `Cmd/Ctrl+K`.
5. **Easy Mode Smart Summary Engine (`src/helpers/smartSummary.ts` + `EasyDashboard.vue`)**: Pure, zero-dependency reactive summary layer computing natural-language status headlines, top downloader/uploader, soonest ETA, recent completions, and health anomalies in a CSS Container-Query Bento Grid.
6. **Client-Side `.torrent` Preview & Server File Explorer (`src/helpers/bencode.ts` + `ServerFileExplorerDialog.vue`)**: Zero-dependency Bencode parser for pre-upload `.torrent` file-tree inspection and visual directory browsing via qBittorrent 5+ `getDirectoryContent`.

## qBittorrent API Integration

- Uses `/api/v2/sync/maindata` with incremental `rid` diffs, `useDocumentVisibility()` background polling throttling, and real exponential reconnect backoff in `maindataStore`.
- Production builds strip `MockProvider`/`@faker-js/faker` via Vite alias and render `PieceCanvas` (2D `<canvas>`) and `SpeedGraph` (reactive SVG) with zero heavyweight graphics/charting runtime dependencies.
- Feature availability is gated via numeric semver comparison in `appStore.isFeatureAvailable()` (supporting qBittorrent 5.0–5.3, including category share limits and 5.3 `export_dir` tolerance).
- Search polling uses per-tab in-flight guards in `searchEngineStore` to prevent overlapping offset desyncs.
- Backend settings sync uses isolated `auratorrent_*` keys with one-time legacy import from `vuetorrent_*`.

## PWA & Offline Support

`vite-plugin-pwa` generates a Service Worker (`sw.js`) caching static assets and fonts while keeping navigation `NetworkOnly`, with full `env(safe-area-inset-top)` iOS PWA safe-area handling.
