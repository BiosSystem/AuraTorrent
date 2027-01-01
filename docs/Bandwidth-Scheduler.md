# Bandwidth Scheduler Matrix

The Bandwidth Scheduler Matrix visually represents and controls qBittorrent's global bandwidth limits across a 7-day, 24-hour cycle.

## Core Logic

1. **The Grid (7x24)**: The UI presents a 168-cell matrix (Mon–Sun × 00:00–23:00) with the current day/hour highlighted.
2. **Cell States**:
   - `0` — **Normal**: Default limits (disables Alternative Speed Limits and resumes the torrents the scheduler stopped).
   - `1` — **Slow**: Enables qBittorrent Alternative Speed Limits and resumes the torrents the scheduler stopped.
   - `2` — **Stop**: Stops the running torrents (`/torrents/stop` on qBittorrent 5, `/torrents/pause` on 4).
3. **Activation & Persistence**: Stored in `localStorage` under `aura_bandwidth_schedule` and `aura_bandwidth_schedule_enabled`. The scheduler is off by default until toggled **Active** in the dialog. The torrents it stopped are listed per server under `aura_bandwidth_schedule_stopped_<server id>`, so a page reload does not lose them. Only these are resumed when the Stop hours end or the schedule is switched off; torrents you paused yourself stay paused.
4. **Tick Evaluation**: While authenticated and active, `App.vue` evaluates the current hour every 60 seconds (and immediately on save) via `src/composables/BandwidthScheduler.ts`.

## Resilience and Fallback

Because evaluation runs in the browser, it only executes while an AuraTorrent tab or PWA window is open. For unattended 24/7 throttling, combine it with qBittorrent's native Alternative Speed Limit schedule.
