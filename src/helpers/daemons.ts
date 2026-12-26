export type TorrentClientType = 'qbittorrent' | 'transmission' | 'deluge' | 'flood'

export interface ClientTypeMeta {
  value: TorrentClientType
  label: string
  shortLabel: string
  defaultPath: string
  placeholder: string
  color: string
  icon: string
}

export const CLIENT_TYPES: ClientTypeMeta[] = [
  {
    value: 'qbittorrent',
    label: 'qBittorrent (WebAPI v2)',
    shortLabel: 'qBit',
    defaultPath: '/api/v2',
    placeholder: 'https://seedbox.example.com/qbittorrent/api/v2',
    color: '#00d4ff',
    icon: 'mdi-download-network',
  },
  {
    value: 'transmission',
    label: 'Transmission (RPC)',
    shortLabel: 'Trans',
    defaultPath: '/transmission/rpc',
    placeholder: 'https://vps.example.com:9091/transmission/rpc',
    color: '#f43f5e',
    icon: 'mdi-transmission-tower',
  },
  {
    value: 'deluge',
    label: 'Deluge (Web JSON-RPC)',
    shortLabel: 'Deluge',
    defaultPath: '/json',
    placeholder: 'https://seedbox.example.com/deluge/json',
    color: '#3b82f6',
    icon: 'mdi-water',
  },
  {
    value: 'flood',
    label: 'rTorrent / Flood (REST API)',
    shortLabel: 'Flood',
    defaultPath: '/api',
    placeholder: 'https://vps.example.com:3000/api',
    color: '#a78bfa',
    icon: 'mdi-waves',
  },
]

export interface DaemonConfig {
  id: string
  label: string
  url: string
  clientType: TorrentClientType
  apiKey?: string
}

export const DAEMONS_STORAGE_KEY = 'auratorrent_daemons'
export const DAEMON_KEYS_SESSION_KEY = 'auratorrent_daemon_keys'
export const ACTIVE_DAEMON_ID_KEY = 'auratorrent_active_daemon_id'

export const DEFAULT_LOCAL_DAEMON: DaemonConfig = {
  id: 'local',
  label: 'Local Instance',
  url: '',
  clientType: 'qbittorrent',
}

const VALID_CLIENT_TYPES = new Set<TorrentClientType>(['qbittorrent', 'transmission', 'deluge', 'flood'])

export function getClientMeta(type: TorrentClientType | undefined): ClientTypeMeta {
  return CLIENT_TYPES.find(c => c.value === type) ?? CLIENT_TYPES[0]
}

export function isSafeEndpointUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return true
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function normalizeDaemonUrl(url: string, clientType: TorrentClientType): string {
  const trimmed = url.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (!isSafeEndpointUrl(trimmed)) return ''
  if (clientType === 'qbittorrent' && !trimmed.endsWith('/api/v2') && /^https?:\/\//i.test(trimmed)) {
    return `${trimmed}/api/v2`
  }
  if (clientType === 'transmission' && !trimmed.endsWith('/transmission/rpc') && /^https?:\/\//i.test(trimmed)) {
    return `${trimmed}/transmission/rpc`
  }
  if (clientType === 'deluge' && !trimmed.endsWith('/json') && /^https?:\/\//i.test(trimmed)) {
    return `${trimmed}/json`
  }
  if (clientType === 'flood' && !trimmed.endsWith('/api') && /^https?:\/\//i.test(trimmed)) {
    return `${trimmed}/api`
  }
  return trimmed
}

function loadSessionDaemonKeys(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(DAEMON_KEYS_SESSION_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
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
    const sessionKeys = loadSessionDaemonKeys()
    const valid: DaemonConfig[] = parsed
      .filter(
        (item): item is Partial<DaemonConfig> & { id: string; label: string; url: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as DaemonConfig).id === 'string' &&
          typeof (item as DaemonConfig).label === 'string' &&
          typeof (item as DaemonConfig).url === 'string' &&
          isSafeEndpointUrl((item as DaemonConfig).url)
      )
      .map(item => ({
        id: item.id,
        label: item.label,
        url: item.url,
        clientType: item.clientType && VALID_CLIENT_TYPES.has(item.clientType) ? item.clientType : 'qbittorrent',
        apiKey: sessionKeys[item.id] || undefined,
      }))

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
  // Never persist Bearer API keys in localStorage; keep them in sessionStorage only.
  const sanitized = daemons.map(({ apiKey: _unused, ...rest }) => rest)
  localStorage.setItem(DAEMONS_STORAGE_KEY, JSON.stringify(sanitized))
  const keys: Record<string, string> = {}
  for (const d of daemons) {
    if (d.apiKey?.trim()) keys[d.id] = d.apiKey.trim()
  }
  sessionStorage.setItem(DAEMON_KEYS_SESSION_KEY, JSON.stringify(keys))
}

export function getActiveDaemonId(): string {
  if (typeof window === 'undefined') return 'local'
  return localStorage.getItem(ACTIVE_DAEMON_ID_KEY) || 'local'
}

export function setActiveDaemonId(id: string): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(ACTIVE_DAEMON_ID_KEY, id)
}

export function getActiveDaemon(): DaemonConfig {
  const list = loadDaemons()
  const activeId = getActiveDaemonId()
  return list.find(d => d.id === activeId) ?? list[0] ?? { ...DEFAULT_LOCAL_DAEMON }
}
