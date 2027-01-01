import { getActiveDaemonId } from './daemons'

export type ScheduleMode = 0 | 1 | 2 // 0: Normal, 1: Slow (Alt Speed), 2: Stop (pause running torrents)

export interface BandwidthScheduleState {
  enabled: boolean
  matrix: ScheduleMode[][]
}

export const BANDWIDTH_SCHEDULE_KEY = 'aura_bandwidth_schedule'
export const BANDWIDTH_SCHEDULE_ENABLED_KEY = 'aura_bandwidth_schedule_enabled'
export const BANDWIDTH_SCHEDULE_STOPPED_KEY = 'aura_bandwidth_schedule_stopped'

export function createEmptyScheduleMatrix(): ScheduleMode[][] {
  return Array.from({ length: 7 }, () => Array<ScheduleMode>(24).fill(0))
}

export function sanitizeScheduleMatrix(raw: unknown): ScheduleMode[][] {
  if (!Array.isArray(raw) || raw.length !== 7) {
    return createEmptyScheduleMatrix()
  }
  return raw.map(row => {
    if (!Array.isArray(row) || row.length !== 24) {
      return Array<ScheduleMode>(24).fill(0)
    }
    return row.map(cell => (cell === 1 || cell === 2 ? cell : 0))
  })
}

export function loadBandwidthSchedule(): BandwidthScheduleState {
  if (typeof window === 'undefined') {
    return { enabled: false, matrix: createEmptyScheduleMatrix() }
  }
  let matrix = createEmptyScheduleMatrix()
  const saved = localStorage.getItem(BANDWIDTH_SCHEDULE_KEY)
  if (saved) {
    try {
      matrix = sanitizeScheduleMatrix(JSON.parse(saved))
    } catch {
      matrix = createEmptyScheduleMatrix()
    }
  }
  const enabled = localStorage.getItem(BANDWIDTH_SCHEDULE_ENABLED_KEY) === 'true'
  return { enabled, matrix }
}

export function saveBandwidthSchedule(matrix: ScheduleMode[][], enabled: boolean): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(BANDWIDTH_SCHEDULE_KEY, JSON.stringify(sanitizeScheduleMatrix(matrix)))
  localStorage.setItem(BANDWIDTH_SCHEDULE_ENABLED_KEY, String(enabled))
}

/** Hashes the scheduler stopped on the active server. Kept per server, so switching servers never mixes them. */
export function loadStoppedHashes(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(`${BANDWIDTH_SCHEDULE_STOPPED_KEY}_${getActiveDaemonId()}`) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(hash => typeof hash === 'string') : []
  } catch {
    return []
  }
}

export function saveStoppedHashes(hashes: string[]): void {
  const key = `${BANDWIDTH_SCHEDULE_STOPPED_KEY}_${getActiveDaemonId()}`
  if (hashes.length) localStorage.setItem(key, JSON.stringify(hashes))
  else localStorage.removeItem(key)
}

/**
 * Maps a Date into our Mon=0..Sun=6 x 0..23 matrix and returns its ScheduleMode.
 */
export function getScheduledMode(matrix: ScheduleMode[][], date: Date = new Date()): ScheduleMode {
  const jsDay = date.getDay() // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const dayIdx = (jsDay + 6) % 7 // 0 = Mon, ..., 6 = Sun
  const hourIdx = date.getHours()
  const mode = matrix[dayIdx]?.[hourIdx]
  return mode === 1 || mode === 2 ? mode : 0
}
