import { TorrentState } from '@/constants/vuetorrent'
import { getScheduledMode, loadBandwidthSchedule, loadStoppedHashes, saveStoppedHashes, type ScheduleMode } from '@/helpers/bandwidthScheduler'
import { useAppStore, useMaindataStore, useTorrentStore } from '@/stores'

export function useBandwidthScheduler() {
  const notRunning = [TorrentState.DL_STOPPED, TorrentState.UL_STOPPED, TorrentState.ERROR, TorrentState.MISSING_FILES]
  const appStore = useAppStore()
  const maindataStore = useMaindataStore()
  const torrentStore = useTorrentStore()
  let lastAppliedMode: ScheduleMode | null = null

  async function stopRunning() {
    const running = torrentStore.torrents.filter(t => !notRunning.includes(t.state)).map(t => t.hash)
    if (!running.length) return
    // Saved before the call, so a reload in between cannot lose them.
    saveStoppedHashes([...new Set([...loadStoppedHashes(), ...running])])
    await torrentStore.pauseTorrents(running)
  }

  async function resumeStopped() {
    const stopped = loadStoppedHashes()
    if (!stopped.length) return
    const present = new Set(torrentStore.torrents.map(t => t.hash))
    const hashes = stopped.filter(hash => present.has(hash))
    if (hashes.length) await torrentStore.resumeTorrents(hashes)
    saveStoppedHashes([])
  }

  async function evaluate() {
    if (!appStore.isAuthenticated || !maindataStore.serverState) return
    const { enabled, matrix } = loadBandwidthSchedule()
    const targetMode = enabled ? getScheduledMode(matrix) : null
    if (enabled && targetMode === lastAppliedMode) return

    try {
      if (targetMode === 2) {
        await stopRunning()
      } else {
        const isAltSpeedOn = Boolean(maindataStore.serverState.use_alt_speed_limits)
        if (targetMode !== null && isAltSpeedOn !== (targetMode === 1)) await appStore.toggleAlternativeMode()
        await resumeStopped()
      }
      lastAppliedMode = targetMode
    } catch (err) {
      console.error('Bandwidth scheduler failed to apply mode:', err)
    }
  }

  function reset() {
    lastAppliedMode = null
  }

  return { evaluate, reset }
}
