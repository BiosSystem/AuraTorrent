import { formatData, formatDuration, formatSpeed } from '.'
import { ConnectionStatus } from '@/constants/qbit'
import { TorrentState } from '@/constants/vuetorrent'
import type { ServerState } from '@/types/qbit/models'
import type { Torrent } from '@/types/vuetorrent'

export interface SummaryAnomaly {
  id: string
  severity: 'error' | 'warning'
  title: string
  detail: string
  filterStates?: TorrentState[]
}

export interface SmartSummaryResult {
  counts: {
    total: number
    downloading: number
    seeding: number
    stalled: number
    errored: number
    paused: number
    completed: number
  }
  topDownloader: Torrent | null
  topUploader: Torrent | null
  finishingSoonest: Torrent | null
  recentlyCompleted: Torrent[]
  anomalies: SummaryAnomaly[]
  pulseHeadline: string
  pulseSubline: string
  isHealthy: boolean
}

const DOWNLOADING_STATES = new Set<TorrentState>([TorrentState.DOWNLOADING, TorrentState.DL_FORCED, TorrentState.META_DOWNLOAD])
const SEEDING_STATES = new Set<TorrentState>([TorrentState.UPLOADING, TorrentState.UL_FORCED, TorrentState.UL_STALLED])
const ERROR_STATES = new Set<TorrentState>([TorrentState.ERROR, TorrentState.MISSING_FILES])
const PAUSED_STATES = new Set<TorrentState>([TorrentState.DL_STOPPED, TorrentState.UL_STOPPED])

const LOW_DISK_THRESHOLD_BYTES = 20 * 1024 * 1024 * 1024 // 20 GiB
const MAX_REALISTIC_ETA = 8_640_000 // qBittorrent uses 8640000 for infinity

export function buildSmartSummary(
  torrents: Torrent[],
  serverState: Partial<ServerState> | undefined,
  options: { useBitSpeed?: boolean; useBinarySize?: boolean } = {}
): SmartSummaryResult {
  const { useBitSpeed = false, useBinarySize = false } = options

  let downloading = 0
  let seeding = 0
  let stalled = 0
  let errored = 0
  let paused = 0
  let completed = 0

  let topDownloader: Torrent | null = null
  let topUploader: Torrent | null = null
  let finishingSoonest: Torrent | null = null
  const completedList: Torrent[] = []

  for (const t of torrents) {
    if (DOWNLOADING_STATES.has(t.state)) downloading++
    if (SEEDING_STATES.has(t.state)) seeding++
    if (t.state === TorrentState.DL_STALLED) stalled++
    if (ERROR_STATES.has(t.state)) errored++
    if (PAUSED_STATES.has(t.state)) paused++
    if (t.progress >= 1) {
      completed++
      if (t.completed_on > 0) completedList.push(t)
    }

    if (t.dlspeed > 0 && (!topDownloader || t.dlspeed > topDownloader.dlspeed)) {
      topDownloader = t
    }
    if (t.upspeed > 0 && (!topUploader || t.upspeed > topUploader.upspeed)) {
      topUploader = t
    }
    if (t.progress < 1 && t.eta > 0 && t.eta < MAX_REALISTIC_ETA && (!finishingSoonest || t.eta < finishingSoonest.eta)) {
      finishingSoonest = t
    }
  }

  completedList.sort((a, b) => b.completed_on - a.completed_on)
  const recentlyCompleted = completedList.slice(0, 4)

  const anomalies: SummaryAnomaly[] = []
  if (errored > 0) {
    anomalies.push({
      id: 'errored',
      severity: 'error',
      title: `${errored} torrent${errored === 1 ? '' : 's'} with errors`,
      detail: 'Missing files or tracker/storage failure detected.',
      filterStates: [TorrentState.ERROR, TorrentState.MISSING_FILES],
    })
  }
  if (stalled > 0) {
    anomalies.push({
      id: 'stalled',
      severity: 'warning',
      title: `${stalled} stalled download${stalled === 1 ? '' : 's'}`,
      detail: 'No active peers or seeds are currently transferring data.',
      filterStates: [TorrentState.DL_STALLED],
    })
  }
  if (serverState?.connection_status === ConnectionStatus.DISCONNECTED) {
    anomalies.push({
      id: 'disconnected',
      severity: 'error',
      title: 'Client disconnected',
      detail: 'Check network interface binding or VPN tunnel.',
    })
  } else if (serverState?.connection_status === ConnectionStatus.FIREWALLED) {
    anomalies.push({
      id: 'firewalled',
      severity: 'warning',
      title: 'Connection firewalled',
      detail: 'Incoming peer connections may be blocked (check port forwarding).',
    })
  }
  if (typeof serverState?.free_space_on_disk === 'number' && serverState.free_space_on_disk > 0 && serverState.free_space_on_disk < LOW_DISK_THRESHOLD_BYTES) {
    anomalies.push({
      id: 'low-disk',
      severity: 'warning',
      title: 'Low disk space',
      detail: `Only ${formatData(serverState.free_space_on_disk, useBinarySize)} remaining on default save path.`,
    })
  }

  const dlSpeed = serverState?.dl_info_speed ?? 0
  const ulSpeed = serverState?.up_info_speed ?? 0

  let pulseHeadline: string
  if (torrents.length === 0) {
    pulseHeadline = 'No torrents yet — add a magnet link or .torrent file to get started.'
  } else if (downloading > 0) {
    const etaPart = finishingSoonest ? ` · next finishes in ${formatDuration(finishingSoonest.eta, 'seconds', finishingSoonest.eta >= 3600 ? 'H[h] m[m]' : 'm[m] s[s]')}` : ''
    pulseHeadline = `Downloading ${downloading} torrent${downloading === 1 ? '' : 's'} at ${formatSpeed(dlSpeed, useBitSpeed)}${etaPart}.`
  } else if (ulSpeed > 0) {
    pulseHeadline =
      seeding > 0
        ? `All downloads complete — seeding ${seeding} torrent${seeding === 1 ? '' : 's'} at ${formatSpeed(ulSpeed, useBitSpeed)}.`
        : `All downloads complete — uploading at ${formatSpeed(ulSpeed, useBitSpeed)}.`
  } else {
    pulseHeadline = `All quiet — ${completed} of ${torrents.length} torrents complete.`
  }

  const subParts: string[] = []
  if (seeding > 0 && downloading > 0) subParts.push(`${seeding} seeding`)
  if (serverState?.use_alt_speed_limits) subParts.push('Alt speed limits active')
  if (typeof serverState?.free_space_on_disk === 'number' && serverState.free_space_on_disk > 0) {
    subParts.push(`${formatData(serverState.free_space_on_disk, useBinarySize)} free`)
  }
  if (anomalies.length > 0) {
    subParts.push(`${anomalies.length} item${anomalies.length === 1 ? '' : 's'} need attention`)
  }

  return {
    counts: {
      total: torrents.length,
      downloading,
      seeding,
      stalled,
      errored,
      paused,
      completed,
    },
    topDownloader,
    topUploader,
    finishingSoonest,
    recentlyCompleted,
    anomalies,
    pulseHeadline,
    pulseSubline: subParts.join(' · ') || 'System ready',
    isHealthy: anomalies.length === 0,
  }
}
