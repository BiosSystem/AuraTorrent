import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import type IProvider from './IProvider'
import QBitProvider from './QbitProvider'
import { ConnectionStatus, TorrentState } from '@/constants/qbit'
import { getActiveDaemon, isSafeEndpointUrl, type TorrentClientType } from '@/helpers/daemons'
import type { QbitTorrent, ServerState } from '@/types/qbit/models'
import type { AddTorrentPayload, LoginPayload } from '@/types/qbit/payloads'
import type { MaindataResponse } from '@/types/qbit/responses'

function mapTransmissionState(status: number, error: number): TorrentState {
  if (error > 0) return TorrentState.ERROR
  switch (status) {
    case 0:
      return TorrentState.STOPPED_DL
    case 1:
    case 2:
      return TorrentState.CHECKING_DL
    case 3:
      return TorrentState.QUEUED_DL
    case 4:
      return TorrentState.DOWNLOADING
    case 5:
      return TorrentState.QUEUED_UP
    case 6:
      return TorrentState.UPLOADING
    default:
      return TorrentState.UNKNOWN
  }
}

function mapDelugeState(state: string): TorrentState {
  switch (state) {
    case 'Downloading':
      return TorrentState.DOWNLOADING
    case 'Seeding':
      return TorrentState.UPLOADING
    case 'Paused':
      return TorrentState.STOPPED_DL
    case 'Checking':
      return TorrentState.CHECKING_DL
    case 'Queued':
      return TorrentState.QUEUED_DL
    case 'Error':
      return TorrentState.ERROR
    default:
      return TorrentState.UNKNOWN
  }
}

function mapFloodState(statuses: string[]): TorrentState {
  if (statuses.includes('error')) return TorrentState.ERROR
  if (statuses.includes('checking')) return TorrentState.CHECKING_DL
  if (statuses.includes('downloading')) return TorrentState.DOWNLOADING
  if (statuses.includes('seeding')) return TorrentState.UPLOADING
  if (statuses.includes('stopped') || statuses.includes('inactive')) return TorrentState.STOPPED_DL
  return TorrentState.UNKNOWN
}

function makeEmptyServerState(overrides: Partial<ServerState> = {}): ServerState {
  return {
    alltime_dl: 0,
    alltime_ul: 0,
    average_time_queue: 0,
    connection_status: ConnectionStatus.CONNECTED,
    dht_nodes: 0,
    dl_info_data: 0,
    dl_info_speed: 0,
    dl_rate_limit: 0,
    free_space_on_disk: 0,
    global_ratio: '0.00',
    queued_io_jobs: 0,
    queueing: false,
    read_cache_hits: '0',
    read_cache_overload: '0',
    refresh_interval: 2000,
    total_buffers_size: 0,
    total_peer_connections: 0,
    total_queued_size: 0,
    total_wasted_session: 0,
    up_info_data: 0,
    up_info_speed: 0,
    up_rate_limit: 0,
    use_alt_speed_limits: false,
    use_subcategories: false,
    write_cache_overload: '0',
    ...overrides,
  }
}

function makeBaseQbitTorrent(partial: Partial<QbitTorrent> & { hash: string; name: string }): QbitTorrent {
  return {
    added_on: 0,
    amount_left: 0,
    auto_tmm: false,
    availability: 1,
    category: '',
    comment: '',
    completed: 0,
    completion_on: 0,
    content_path: '',
    dl_limit: -1,
    dlspeed: 0,
    download_path: '',
    downloaded: 0,
    downloaded_session: 0,
    eta: 8640000,
    f_l_piece_prio: false,
    force_start: false,
    has_metadata: true,
    inactive_seeding_time_limit: -2,
    infohash_v1: partial.hash,
    infohash_v2: '',
    last_activity: 0,
    magnet_uri: '',
    max_inactive_seeding_time: -1,
    max_ratio: -1,
    max_seeding_time: -1,
    num_complete: 0,
    num_incomplete: 0,
    num_leechs: 0,
    num_seeds: 0,
    popularity: 0,
    priority: 0,
    private: false,
    progress: 0,
    ratio: 0,
    ratio_limit: -2,
    reannounce: 0,
    root_path: '',
    save_path: '',
    seeding_time: 0,
    seeding_time_limit: -2,
    seen_complete: 0,
    seq_dl: false,
    size: 0,
    state: TorrentState.UNKNOWN,
    super_seeding: false,
    tags: '',
    time_active: 0,
    total_size: 0,
    tracker: '',
    trackers_count: 0,
    up_limit: -1,
    uploaded: 0,
    uploaded_session: 0,
    upspeed: 0,
    ...partial,
  }
}

/**
 * Multi-client adapter delegating qBittorrent directly to QBitProvider,
 * while translating Transmission RPC, Deluge Web JSON-RPC, and Flood/rTorrent REST
 * into AuraTorrent's standard IProvider contract.
 */
function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `Basic ${btoa(bin)}`
}

export function createMultiClientProvider(qbitBase: QBitProvider): IProvider {
  const clientHttp: AxiosInstance = axios.create({ timeout: 15000, withCredentials: true })
  let transmissionSessionId = ''
  let transmissionBasicAuth = ''
  let delugeReqId = 1

  function activeType(): TorrentClientType {
    return getActiveDaemon().clientType
  }

  function activeUrl(): string {
    return getActiveDaemon().url
  }

  async function transmissionRpc(method: string, args: Record<string, unknown> = {}) {
    const url = activeUrl()
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (transmissionSessionId) headers['X-Transmission-Session-Id'] = transmissionSessionId
    if (transmissionBasicAuth) headers.Authorization = transmissionBasicAuth

    let resp = await clientHttp.post(url, { method, arguments: args }, { headers, validateStatus: () => true })
    if (resp.status === 409) {
      const sid = resp.headers['x-transmission-session-id']
      if (typeof sid === 'string' && sid) {
        transmissionSessionId = sid
        headers['X-Transmission-Session-Id'] = sid
        resp = await clientHttp.post(url, { method, arguments: args }, { headers, validateStatus: () => true })
      }
    }
    if (resp.status < 200 || resp.status >= 300) {
      throw new Error(`Transmission RPC failed (${resp.status})`)
    }
    return resp.data?.arguments ?? {}
  }

  async function delugeRpc(method: string, params: unknown[] = []) {
    const url = activeUrl()
    const resp = await clientHttp.post(url, { id: delugeReqId++, method, params }, { headers: { 'Content-Type': 'application/json' } })
    if (resp.data?.error) {
      throw new Error(resp.data.error.message || 'Deluge RPC error')
    }
    return resp.data?.result
  }

  async function floodRequest<T = any>(method: 'get' | 'post', path: string, data?: unknown): Promise<T> {
    const base = activeUrl().replace(/\/+$/, '')
    const resp = await clientHttp.request<T>({ method, url: `${base}${path}`, data })
    return resp.data
  }

  const overrides: Partial<IProvider> = {
    async login(params: LoginPayload): Promise<AxiosResponse<string, string>> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.login(params)

      if (type === 'transmission') {
        transmissionBasicAuth = params.username || params.password ? encodeBasicAuth(params.username, params.password) : ''
        try {
          await transmissionRpc('session-get')
          return { status: 200, data: 'Ok.', statusText: 'OK', headers: {}, config: {} as never }
        } catch {
          transmissionBasicAuth = ''
          return { status: 401, data: 'Unauthorized', statusText: 'Unauthorized', headers: {}, config: {} as never }
        }
      }

      if (type === 'deluge') {
        const ok = await delugeRpc('auth.login', [params.password])
        return { status: ok ? 200 : 401, data: ok ? 'Ok.' : 'Fails.', statusText: ok ? 'OK' : 'Unauthorized', headers: {}, config: {} as never }
      }

      // Flood / rTorrent
      const resp = await clientHttp.post(
        `${activeUrl().replace(/\/+$/, '')}/auth/authenticate`,
        { username: params.username, password: params.password },
        { validateStatus: () => true }
      )
      return { status: resp.status, data: resp.status < 300 ? 'Ok.' : 'Fails.', statusText: resp.statusText, headers: resp.headers, config: {} as never }
    },

    async logout(): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.logout()
      transmissionBasicAuth = ''
      transmissionSessionId = ''
      if (type === 'deluge') {
        await delugeRpc('auth.delete_session').catch(() => {})
      } else if (type === 'flood') {
        await floodRequest('get', '/auth/logout').catch(() => {})
      }
    },

    async getVersion(): Promise<string> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.getVersion()
      if (type === 'transmission') {
        const res = await transmissionRpc('session-get')
        return `5.0.0-transmission-${res.version ?? 'rpc'}`
      }
      if (type === 'deluge') {
        const ok = await delugeRpc('auth.check_session')
        if (!ok) throw new Error('Not authenticated')
        return '5.0.0-deluge'
      }
      await floodRequest('get', '/auth/verify')
      return '5.0.0-flood'
    },

    async getBuildInfo() {
      if (activeType() === 'qbittorrent') return qbitBase.getBuildInfo()
      return undefined
    },

    async getPreferences() {
      if (activeType() === 'qbittorrent') return qbitBase.getPreferences()
      return {} as never
    },

    async getLogs(afterId?: number, logsToInclude?: never) {
      if (activeType() === 'qbittorrent') return qbitBase.getLogs(afterId, logsToInclude)
      return []
    },

    async getCookies() {
      if (activeType() === 'qbittorrent') return qbitBase.getCookies()
      return []
    },

    async getFeeds(withData: boolean) {
      if (activeType() === 'qbittorrent') return qbitBase.getFeeds(withData)
      return []
    },

    async getRules() {
      if (activeType() === 'qbittorrent') return qbitBase.getRules()
      return []
    },

    async getSearchPlugins() {
      if (activeType() === 'qbittorrent') return qbitBase.getSearchPlugins()
      return []
    },

    async getMaindata(rid?: number): Promise<MaindataResponse> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.getMaindata(rid)

      const torrentsMap: Record<string, QbitTorrent> = {}
      let dlSpeed = 0
      let ulSpeed = 0
      let freeSpace = 0
      let altSpeed = false

      if (type === 'transmission') {
        const [torRes, sessRes, statsRes] = await Promise.all([
          transmissionRpc('torrent-get', {
            fields: [
              'id',
              'hashString',
              'name',
              'status',
              'error',
              'percentDone',
              'totalSize',
              'downloadedEver',
              'uploadedEver',
              'rateDownload',
              'rateUpload',
              'eta',
              'downloadDir',
              'addedDate',
              'doneDate',
              'uploadRatio',
              'peersSendingToUs',
              'peersGettingFromUs',
            ],
          }),
          transmissionRpc('session-get'),
          transmissionRpc('session-stats'),
        ])
        altSpeed = Boolean(sessRes['alt-speed-enabled'])
        freeSpace = Number(sessRes['download-dir-free-space'] ?? 0)
        for (const t of torRes.torrents ?? []) {
          const hash = String(t.hashString ?? t.id)
          const dls = Number(t.rateDownload ?? 0)
          const uls = Number(t.rateUpload ?? 0)
          dlSpeed += dls
          ulSpeed += uls
          torrentsMap[hash] = makeBaseQbitTorrent({
            hash,
            name: String(t.name ?? hash),
            state: mapTransmissionState(Number(t.status ?? 0), Number(t.error ?? 0)),
            progress: Number(t.percentDone ?? 0),
            size: Number(t.totalSize ?? 0),
            total_size: Number(t.totalSize ?? 0),
            downloaded: Number(t.downloadedEver ?? 0),
            uploaded: Number(t.uploadedEver ?? 0),
            dlspeed: dls,
            upspeed: uls,
            eta: Number(t.eta ?? -1) < 0 ? 8640000 : Number(t.eta),
            save_path: String(t.downloadDir ?? ''),
            added_on: Number(t.addedDate ?? 0),
            completion_on: Number(t.doneDate ?? 0),
            ratio: Number(t.uploadRatio ?? 0),
            num_seeds: Number(t.peersSendingToUs ?? 0),
            num_leechs: Number(t.peersGettingFromUs ?? 0),
          })
        }
        return {
          rid: (rid ?? 0) + 1,
          full_update: true,
          torrents: torrentsMap,
          categories: {},
          tags: [],
          trackers: {},
          server_state: makeEmptyServerState({
            dl_info_speed: dlSpeed,
            up_info_speed: ulSpeed,
            dl_info_data: Number(statsRes['current-stats']?.downloadedBytes ?? 0),
            up_info_data: Number(statsRes['current-stats']?.uploadedBytes ?? 0),
            alltime_dl: Number(statsRes['cumulative-stats']?.downloadedBytes ?? 0),
            alltime_ul: Number(statsRes['cumulative-stats']?.uploadedBytes ?? 0),
            free_space_on_disk: freeSpace,
            use_alt_speed_limits: altSpeed,
          }),
        }
      }

      if (type === 'deluge') {
        const ui = await delugeRpc('web.update_ui', [
          [
            'name',
            'state',
            'progress',
            'total_size',
            'download_payload_rate',
            'upload_payload_rate',
            'eta',
            'ratio',
            'save_path',
            'time_added',
            'total_uploaded',
            'total_done',
            'num_seeds',
            'num_peers',
            'label',
          ],
          {},
        ])
        const delugeTorrents = (ui?.torrents ?? {}) as Record<string, Record<string, unknown>>
        for (const [hash, t] of Object.entries(delugeTorrents)) {
          const dls = Number(t.download_payload_rate ?? 0)
          const uls = Number(t.upload_payload_rate ?? 0)
          dlSpeed += dls
          ulSpeed += uls
          torrentsMap[hash] = makeBaseQbitTorrent({
            hash,
            name: typeof t.name === 'string' ? t.name : hash,
            state: mapDelugeState(typeof t.state === 'string' ? t.state : ''),
            progress: Number(t.progress ?? 0) / 100,
            size: Number(t.total_size ?? 0),
            total_size: Number(t.total_size ?? 0),
            downloaded: Number(t.total_done ?? 0),
            uploaded: Number(t.total_uploaded ?? 0),
            dlspeed: dls,
            upspeed: uls,
            eta: Number(t.eta ?? 0) <= 0 ? 8640000 : Number(t.eta),
            ratio: Number(t.ratio ?? 0),
            save_path: typeof t.save_path === 'string' ? t.save_path : '',
            added_on: Number(t.time_added ?? 0),
            category: typeof t.label === 'string' ? t.label : '',
            num_seeds: Number(t.num_seeds ?? 0),
            num_leechs: Number(t.num_peers ?? 0),
          })
        }
        return {
          rid: (rid ?? 0) + 1,
          full_update: true,
          torrents: torrentsMap,
          categories: {},
          tags: [],
          trackers: {},
          server_state: makeEmptyServerState({
            dl_info_speed: Number(ui?.stats?.download_rate ?? dlSpeed),
            up_info_speed: Number(ui?.stats?.upload_rate ?? ulSpeed),
            free_space_on_disk: Number(ui?.stats?.free_space ?? 0),
            dht_nodes: Number(ui?.stats?.dht_nodes ?? 0),
          }),
        }
      }

      // Flood / rTorrent
      const floodRes = await floodRequest<{ torrents?: Record<string, Record<string, unknown>> }>('get', '/torrents')
      for (const [hash, t] of Object.entries(floodRes?.torrents ?? {})) {
        const dls = Number(t.downRate ?? 0)
        const uls = Number(t.upRate ?? 0)
        dlSpeed += dls
        ulSpeed += uls
        torrentsMap[hash] = makeBaseQbitTorrent({
          hash,
          name: typeof t.name === 'string' ? t.name : hash,
          state: mapFloodState(Array.isArray(t.status) ? (t.status as string[]) : []),
          progress: Number(t.percentComplete ?? 0) / 100,
          size: Number(t.sizeBytes ?? 0),
          total_size: Number(t.sizeBytes ?? 0),
          downloaded: Number(t.bytesDone ?? 0),
          uploaded: Number(t.upTotal ?? 0),
          dlspeed: dls,
          upspeed: uls,
          eta: Number(t.eta ?? -1) < 0 ? 8640000 : Number(t.eta),
          ratio: Number(t.ratio ?? 0),
          save_path: typeof t.directory === 'string' ? t.directory : '',
          added_on: Number(t.dateAdded ?? 0),
          completion_on: Number(t.dateFinished ?? 0),
          tags: Array.isArray(t.tags) ? (t.tags as string[]).join(', ') : '',
          num_seeds: Number(t.seedsConnected ?? 0),
          num_leechs: Number(t.peersConnected ?? 0),
        })
      }
      return {
        rid: (rid ?? 0) + 1,
        full_update: true,
        torrents: torrentsMap,
        categories: {},
        tags: [],
        trackers: {},
        server_state: makeEmptyServerState({
          dl_info_speed: dlSpeed,
          up_info_speed: ulSpeed,
        }),
      }
    },

    async pauseTorrents(hashes: string[]): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.pauseTorrents(hashes)
      const isAll = hashes.includes('all')
      if (type === 'transmission') {
        await transmissionRpc('torrent-stop', isAll ? {} : { ids: hashes })
      } else if (type === 'deluge') {
        await delugeRpc(isAll ? 'core.pause_all_torrents' : 'core.pause_torrent', isAll ? [] : [hashes])
      } else {
        await floodRequest('post', '/torrents/stop', { hashes: isAll ? Object.keys((await this.getMaindata!()).torrents ?? {}) : hashes })
      }
    },

    async resumeTorrents(hashes: string[]): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.resumeTorrents(hashes)
      const isAll = hashes.includes('all')
      if (type === 'transmission') {
        await transmissionRpc('torrent-start', isAll ? {} : { ids: hashes })
      } else if (type === 'deluge') {
        await delugeRpc(isAll ? 'core.resume_all_torrents' : 'core.resume_torrent', isAll ? [] : [hashes])
      } else {
        await floodRequest('post', '/torrents/start', { hashes: isAll ? Object.keys((await this.getMaindata!()).torrents ?? {}) : hashes })
      }
    },

    async deleteTorrents(hashes: string[], deleteFiles: boolean): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.deleteTorrents(hashes, deleteFiles)
      if (type === 'transmission') {
        await transmissionRpc('torrent-remove', { ids: hashes, 'delete-local-data': deleteFiles })
      } else if (type === 'deluge') {
        await Promise.all(hashes.map(h => delugeRpc('core.remove_torrent', [h, deleteFiles])))
      } else {
        await floodRequest('post', '/torrents/delete', { hashes, deleteData: deleteFiles })
      }
    },

    async addTorrents(torrents: File[], urls: string, params?: AddTorrentPayload): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.addTorrents(torrents, urls, params)

      const urlList = urls
        .split('\n')
        .map(u => u.trim())
        .filter(Boolean)

      if (type === 'transmission') {
        for (const u of urlList) {
          await transmissionRpc('torrent-add', { filename: u, 'download-dir': params?.savepath, paused: Boolean(params?.paused) })
        }
        for (const file of torrents ?? []) {
          const buf = new Uint8Array(await file.arrayBuffer())
          let bin = ''
          for (const b of buf) bin += String.fromCharCode(b)
          await transmissionRpc('torrent-add', { metainfo: btoa(bin), 'download-dir': params?.savepath, paused: Boolean(params?.paused) })
        }
        return
      }

      if (type === 'deluge') {
        const opts: Record<string, unknown> = {}
        if (params?.savepath) opts.download_location = params.savepath
        if (params?.paused) opts.add_paused = true
        for (const u of urlList) {
          await delugeRpc('core.add_torrent_magnet', [u, opts])
        }
        return
      }

      // Flood
      if (urlList.length > 0) {
        await floodRequest('post', '/torrents/add-urls', {
          urls: urlList,
          destination: params?.savepath,
          start: !params?.paused,
        })
      }
    },

    async toggleSpeedLimitsMode(): Promise<void> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.toggleSpeedLimitsMode()
      if (type === 'transmission') {
        const sess = await transmissionRpc('session-get')
        await transmissionRpc('session-set', { 'alt-speed-enabled': !sess['alt-speed-enabled'] })
      }
    },
  }

  return new Proxy(qbitBase, {
    get(target, prop, receiver) {
      if (prop in overrides) {
        return overrides[prop as keyof IProvider]
      }
      const val = Reflect.get(target, prop, receiver)
      return typeof val === 'function' ? val.bind(target) : val
    },
  })
}

export async function testDaemonEndpoint(url: string, clientType: TorrentClientType, apiKey?: string): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const start = performance.now()
  if (url.trim() && !isSafeEndpointUrl(url)) {
    return { ok: false, latencyMs: 0, message: 'Invalid URL scheme: only http://, https://, or relative / paths are allowed.' }
  }
  const target = url.trim() || 'api/v2'
  try {
    if (clientType === 'qbittorrent') {
      const headers: Record<string, string> = {}
      if (apiKey?.trim()) headers.Authorization = `Bearer ${apiKey.trim()}`
      const resp = await axios.get(`${target.replace(/\/+$/, '')}/app/version`, { timeout: 8000, headers, validateStatus: () => true })
      const ms = Math.round(performance.now() - start)
      if (resp.status === 200) return { ok: true, latencyMs: ms, message: `Connected · qBittorrent ${resp.data} (${ms}ms)` }
      if (resp.status === 403) return { ok: true, latencyMs: ms, message: `Reachable (${ms}ms) · Login required` }
      return { ok: false, latencyMs: ms, message: `HTTP ${resp.status} from ${target}` }
    }
    if (clientType === 'transmission') {
      const resp = await axios.post(target, { method: 'session-get' }, { timeout: 8000, validateStatus: () => true })
      const ms = Math.round(performance.now() - start)
      if (resp.status === 200 || resp.status === 409 || resp.status === 401) {
        return { ok: true, latencyMs: ms, message: `Transmission RPC reachable (${ms}ms · HTTP ${resp.status})` }
      }
      return { ok: false, latencyMs: ms, message: `HTTP ${resp.status} from ${target}` }
    }
    if (clientType === 'deluge') {
      const resp = await axios.post(target, { id: 1, method: 'auth.check_session', params: [] }, { timeout: 8000, validateStatus: () => true })
      const ms = Math.round(performance.now() - start)
      if (resp.status === 200) return { ok: true, latencyMs: ms, message: `Deluge Web JSON-RPC reachable (${ms}ms)` }
      return { ok: false, latencyMs: ms, message: `HTTP ${resp.status} from ${target}` }
    }
    const resp = await axios.get(`${target.replace(/\/+$/, '')}/auth/verify`, { timeout: 8000, validateStatus: () => true })
    const ms = Math.round(performance.now() - start)
    if (resp.status === 200 || resp.status === 401) {
      return { ok: true, latencyMs: ms, message: `Flood / rTorrent API reachable (${ms}ms · HTTP ${resp.status})` }
    }
    return { ok: false, latencyMs: ms, message: `HTTP ${resp.status} from ${target}` }
  } catch (err) {
    const ms = Math.round(performance.now() - start)
    const detail = err instanceof Error ? err.message : 'Network error'
    return { ok: false, latencyMs: ms, message: `${detail} (check URL, HTTPS/mixed-content, or CORS headers on your VPS/Seedbox)` }
  }
}
