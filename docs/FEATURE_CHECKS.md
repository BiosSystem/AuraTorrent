# Feature checks

What is tested in AuraTorrent, and what is not. Everything below ran on 2027-01-01 on Windows with Node 24.22.1 and Python 3.12.10:

- `npm test`: 420 tests in 42 files passed.
- `npm run lint`, `vue-tsc`, `npm run build` and `npm run build-demo`: no errors.
- `npm audit`: 0 known vulnerabilities.
- `python -m pytest bot/tests`: 22 passed. The Python packages of the bot were not audited.
- `npx playwright test`: 2 passed (Chromium, desktop and phone size).

No test used a real torrent client, Telegram or Docker.

| Feature | Tests | Not checked |
|---|---|---|
| qBittorrent Web API client (QbitProvider): login, torrents, RSS, search, preferences, creator | `src/services/qbit/QbitProvider.spec.ts` | A torrent add is not repeated after a timeout, and cookies are sent after a password login only. No other endpoint or 4.x and 5.x difference is tested here. Not run against a real qBittorrent, and a login from another address was not tried in a browser. |
| Multi-client adapter: Transmission, Deluge, rTorrent/Flood | `src/services/qbit/MultiClientAdapter.spec.ts` | Sending .torrent files to Deluge and Flood, a Transmission error and the state of torrents with errors are tested with made-up replies. Login, delete and the rest of the translation of lists and details are not tested. Not run against real servers. |
| Server list: saved servers, URL scheme check, API keys kept in sessionStorage | `src/helpers/daemons.spec.ts`, `src/components/Navbar/Navbar.spec.ts` | Editing a server is tested. Switching servers and the connection test are not. |
| Easy Mode smart summary | `src/helpers/smartSummary.spec.ts`, `src/components/Dashboard/EasyDashboard.spec.ts` | The alternative speed button is not tested. |
| Advanced dashboard: list, grid and table, filters, sorting, column resize | `src/constants/vuetorrent/DashboardDefaults.spec.ts`, `src/constants/vuetorrent/Comparators.spec.ts`, `src/constants/vuetorrent/TorrentState.spec.ts`, `src/composables/SearchQuery.spec.ts`, `src/composables/TableResize.spec.ts`, `src/helpers/tableResize.spec.ts`, `src/helpers/comparators.spec.ts`, `src/components/Core/TableComponent.spec.ts`, `src/stores/torrents.spec.ts` | Pause and resume for qBittorrent 4 and 5 are tested. Filters in the torrent store, delete, the right-click menu and the delete confirmation are not. |
| .torrent preview before upload | `src/helpers/bencode.spec.ts` | Torrents in the v2 only format and very deep nesting are not tested. Any file that cannot be read gives no preview. |
| Add torrent: dialog, drag and drop, paste, magnet handler, PWA file handler | `src/pages/MagnetHandler.spec.ts`, `src/components/Settings/VueTorrent/General.spec.ts` | The magnet page and the handler registration are tested. The dialog, drag and drop, paste and opening files with the installed app are not. |
| Server folder browser (qBittorrent 5+) | None | Not tested. qBittorrent decides which folders are shown. |
| Torrent detail: overview, files, trackers, peers, bulk rename, error banner | `src/types/vuetorrent/TreeObjects.spec.ts`, `src/helpers/text.spec.ts`, `src/helpers/path.spec.ts` | Text helpers, link finding with a length limit and the file tree are tested. Rename, priority, tracker edit and the error banner are not. |
| 7x24 bandwidth scheduler | `src/helpers/bandwidthScheduler.spec.ts`, `src/composables/BandwidthScheduler.spec.ts` | The timer in App.vue that starts the check each minute is not tested. Not run against a real client. |
| Command palette (Ctrl+K) | `src/components/Core/CommandPalette.spec.ts` | Only Pause all and Resume all are tested. |
| ThemeLab | `src/helpers/auraTheme.spec.ts` | The dialog is untested. |
| Settings sync with the optional /backend service | `src/composables/BackendSync.spec.ts`, `src/services/backend.spec.ts` | App.vue does not watch for changes after a failed read; that line has no test. The settings service is a separate project and was not run. |
| RSS, search engine, torrent creator, cookie manager, logs, settings pages | `src/components/Dialogs/CookieImportDialog.spec.ts` | The Netscape and header cookie imports are tested. The JSON import, RSS, search, torrent creator, logs and the other settings pages are not, nor is the cleaning of HTML in RSS descriptions. |
| Formatting, number and colour helpers, shared widgets | `src/helpers/data.spec.ts`, `src/helpers/datetime.spec.ts`, `src/helpers/number.spec.ts`, `src/helpers/speed.spec.ts`, `src/helpers/colors.spec.ts`, `src/helpers/misc.spec.ts`, `src/components/Core/AutofillableField.spec.ts`, `src/components/Core/ColoredChip.spec.ts`, `src/components/Core/MixedButton.spec.ts`, `src/components/Navbar/SideWidgets/Cards/BaseCard.spec.ts`, `src/components/Navbar/SideWidgets/Cards/DataCard.spec.ts`, `src/components/Navbar/SideWidgets/Cards/SpeedCard.spec.ts`, `src/components/Navbar/SideWidgets/Cards/StringCard.spec.ts`, `src/components/Navbar/SideWidgets/Cards/UnitCard.spec.ts` | Nothing further noted. |
| App loads (demo mode) | `tests/e2e/dashboard.spec.ts` | Checks only that the page opens with made-up data, in Chromium at desktop and phone size. |
| Telegram bot: allow list, owner, rate limit, alerts, commands, state notifications | `bot/tests/test_bot.py` | Add, pause, resume, delete, add user, the start without an owner, an owner set only by `OWNER_ID` and a login on an IP address are tested with a local stand-in. Alerts, the RSS commands and the notification loop are not. Not run against Telegram or a real qBittorrent. |
| Version check and update | None | Not tested. The app has no updater of its own. It compares its version with the latest release on GitHub, or asks the separate settings service to update. |
| Docker image (nginx), docker-compose, PWA | None | Docker was not used, so the image, its headers and the compose file were read but not run. |
| Release, test and CodeQL workflows | None | Read and parsed, not run. The release job first runs on GitHub after the merge, and its Discord message on the next release. |
