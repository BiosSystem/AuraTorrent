export interface DaemonConfig {
  id: string
  label: string
  url: string
  apiKey?: string
}

export const DAEMONS_STORAGE_KEY = 'auratorrent_daemons'
export const ACTIVE_DAEMON_ID_KEY = 'auratorrent_active_daemon_id'

export const DEFAULT_LOCAL_DAEMON: DaemonConfig = {
  id: 'local',
  label: 'Local Instance',
  url: '',
}

export function loadDaemons(): DaemonConfig[] {
  if (typeof window === 'undefined') return [{ ...DEFAULT_LOCAL_DAEMON }]
  const raw = localStorage.getItem(DAEMONS_STORAGE_KEY)
  if (!raw) return [{ ...DEFAULT_LOCAL_DAEMON }]
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [{ ...DEFAULT_LOCAL_DAEMON }]
    }
    const valid = parsed.filter(
      (item): item is DaemonConfig =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as DaemonConfig).id === 'string' &&
        typeof (item as DaemonConfig).label === 'string' &&
        typeof (item as DaemonConfig).url === 'string'
    )
    if (!valid.some(d => d.id === 'local')) {
      return [{ ...DEFAULT_LOCAL_DAEMON }, ...valid]
    }
    return valid
  } catch {
    return [{ ...DEFAULT_LOCAL_DAEMON }]
  }
}

export function saveDaemons(daemons: DaemonConfig[]): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(DAEMONS_STORAGE_KEY, JSON.stringify(daemons))
}

export function getActiveDaemonId(): string {
  if (typeof window === 'undefined') return 'local'
  return localStorage.getItem(ACTIVE_DAEMON_ID_KEY) || 'local'
}

export function setActiveDaemonId(id: string): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(ACTIVE_DAEMON_ID_KEY, id)
}
