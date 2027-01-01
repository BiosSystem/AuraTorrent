import axios, { type AxiosInstance, type AxiosResponse } from 'axios'
import type IProvider from './IProvider'
import QBitProvider from './QbitProvider'
import { ConnectionStatus, FilePriority, PieceState, TorrentState, TrackerStatus } from '@/constants/qbit'
import { getActiveDaemon, isSafeEndpointUrl, type TorrentClientType } from '@/helpers/daemons'
import type { Peer, QbitTorrent, ServerState, TorrentFile, TorrentProperties, Tracker } from '@/types/qbit/models'
import type { AddTorrentPayload, LoginPayload } from '@/types/qbit/payloads'
import type { MaindataResponse, TorrentPeersResponse } from '@/types/qbit/responses'

function mapTransmissionState(status: number, error: number): TorrentState {
  switch (status) {
    case 0:
      // Only a local error (3) stops a torrent. Tracker warnings (1) and errors (2) leave it running.
      return error === 3 ? TorrentState.ERROR : TorrentState.STOPPED_DL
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
  if (statuses.includes('checking')) return TorrentState.CHECKING_DL
  if (statuses.includes('downloading')) return TorrentState.DOWNLOADING
  if (statuses.includes('seeding')) return TorrentState.UPLOADING
  // After the running states: Flood adds 'error' next to them while the torrent keeps running.
  if (statuses.includes('error')) return TorrentState.ERROR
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

function makeBaseTorrentProperties(partial: Partial<TorrentProperties> & { hash: string }): TorrentProperties {
  return {
    addition_date: 0,
    comment: '',
    completion_date: 0,
    created_by: '',
    creation_date: 0,
    dl_limit: -1,
    dl_speed: 0,
    dl_speed_avg: 0,
    download_path: '',
    eta: 8640000,
    has_metadata: true,
    infohash_v1: partial.hash,
    infohash_v2: '',
    last_seen: 0,
    name: partial.hash,
    nb_connections: 0,
    nb_connections_limit: 0,
    peers: 0,
    peers_total: 0,
    piece_size: 0,
    pieces_have: 0,
    pieces_num: 0,
    private: false,
    reannounce: 0,
    save_path: '',
    seeding_time: 0,
    seeds: 0,
    seeds_total: 0,
    share_ratio: 0,
    time_elapsed: 0,
    total_downloaded: 0,
    total_downloaded_session: 0,
    total_size: 0,
    total_uploaded: 0,
    total_uploaded_session: 0,
    total_wasted: 0,
    up_limit: -1,
    up_speed: 0,
    up_speed_avg: 0,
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

async function encodeFile(file: File): Promise<string> {
  let bin = ''
  for (const b of new Uint8Array(await file.arrayBuffer())) bin += String.fromCharCode(b)
  return btoa(bin)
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
    // Transmission reports a failed command with HTTP 200 and the reason in "result".
    if (resp.data?.result !== 'success') {
      throw new Error(`Transmission: ${resp.data?.result ?? 'unexpected reply'}`)
    }
    return resp.data.arguments ?? {}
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
          await transmissionRpc('torrent-add', { metainfo: await encodeFile(file), 'download-dir': params?.savepath, paused: Boolean(params?.paused) })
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
        for (const file of torrents ?? []) {
          await delugeRpc('core.add_torrent_file', [file.name, await encodeFile(file), opts])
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
      if (torrents?.length) {
        await floodRequest('post', '/torrents/add-files', {
          files: await Promise.all(torrents.map(encodeFile)),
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

    async stopTorrents(hashes: string[]): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.stopTorrents(hashes)
      return this.pauseTorrents!(hashes)
    },

    async stopAllTorrents(): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.stopAllTorrents()
      return this.pauseTorrents!(['all'])
    },

    async pauseAllTorrents(): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.pauseAllTorrents()
      return this.pauseTorrents!(['all'])
    },

    async startTorrents(hashes: string[]): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.startTorrents(hashes)
      return this.resumeTorrents!(hashes)
    },

    async startAllTorrents(): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.startAllTorrents()
      return this.resumeTorrents!(['all'])
    },

    async resumeAllTorrents(): Promise<void> {
      if (activeType() === 'qbittorrent') return qbitBase.resumeAllTorrents()
      return this.resumeTorrents!(['all'])
    },

    async getTorrentPieceStates(hash: string): Promise<PieceState[]> {
      if (activeType() === 'qbittorrent') return qbitBase.getTorrentPieceStates(hash)
      return []
    },

    async getTorrentFiles(hash: string, indexes?: number[]): Promise<TorrentFile[]> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.getTorrentFiles(hash, indexes)

      if (type === 'transmission') {
        const res = await transmissionRpc('torrent-get', { ids: [hash], fields: ['files', 'fileStats'] })
        const t = res.torrents?.[0]
        const files: Array<{ name?: string; length?: number; bytesCompleted?: number }> = t?.files ?? []
        const stats: Array<{ wanted?: boolean; priority?: number }> = t?.fileStats ?? []
        return files.map((f, idx) => {
          const size = Number(f.length ?? 0)
          const done = Number(f.bytesCompleted ?? 0)
          const st = stats[idx]
          let priority = FilePriority.NORMAL
          if (st?.wanted === false) priority = FilePriority.DO_NOT_DOWNLOAD
          else if ((st?.priority ?? 0) > 0) priority = FilePriority.HIGH
          return {
            index: idx,
            name: String(f.name ?? `file_${idx}`),
            size,
            progress: size > 0 ? Math.min(1, done / size) : 1,
            priority,
            availability: 1,
            piece_range: [0, 0],
          }
        })
      }

      if (type === 'deluge') {
        const res = await delugeRpc('core.get_torrent_status', [hash, ['files', 'file_progress', 'file_priorities']])
        const files: Array<{ index?: number; path?: string; size?: number }> = res?.files ?? []
        const progresses: number[] = res?.file_progress ?? []
        const priorities: number[] = res?.file_priorities ?? []
        return files.map((f, idx) => {
          const prio = priorities[idx] ?? 1
          let priority = FilePriority.NORMAL
          if (prio === 0) priority = FilePriority.DO_NOT_DOWNLOAD
          else if (prio >= 7) priority = FilePriority.MAXIMAL
          else if (prio >= 5) priority = FilePriority.HIGH
          return {
            index: Number(f.index ?? idx),
            name: String(f.path ?? `file_${idx}`),
            size: Number(f.size ?? 0),
            progress: Number(progresses[idx] ?? 0),
            priority,
            availability: 1,
            piece_range: [0, 0],
          }
        })
      }

      // Flood / rTorrent
      const floodFiles = await floodRequest<Array<{ index?: number; path?: string; filename?: string; percentComplete?: number; priority?: number; sizeBytes?: number }>>(
        'get',
        `/torrents/${encodeURIComponent(hash)}/contents`
      ).catch(() => [])
      return (Array.isArray(floodFiles) ? floodFiles : []).map((f, idx) => {
        const prio = Number(f.priority ?? 1)
        let priority = FilePriority.NORMAL
        if (prio === 0) priority = FilePriority.DO_NOT_DOWNLOAD
        else if (prio >= 2) priority = FilePriority.HIGH
        return {
          index: Number(f.index ?? idx),
          name: String(f.path || f.filename || `file_${idx}`),
          size: Number(f.sizeBytes ?? 0),
          progress: Number(f.percentComplete ?? 0) / 100,
          priority,
          availability: 1,
          piece_range: [0, 0],
        }
      })
    },

    async getTorrentTrackers(hash: string): Promise<Tracker[]> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.getTorrentTrackers(hash)

      if (type === 'transmission') {
        const res = await transmissionRpc('torrent-get', { ids: [hash], fields: ['trackerStats'] })
        const stats: Array<Record<string, unknown>> = res.torrents?.[0]?.trackerStats ?? []
        return stats.map((s, idx) => {
          const succeeded = Boolean(s.lastAnnounceSucceeded)
          const hasAnnounced = Boolean(s.hasAnnounced)
          let status = TrackerStatus.NOT_YET_CONTACTED
          if (hasAnnounced) status = succeeded ? TrackerStatus.WORKING : TrackerStatus.NOT_WORKING
          return {
            url: typeof s.announce === 'string' ? s.announce : '',
            tier: Number(s.tier ?? idx),
            status,
            num_peers: Number(s.lastAnnouncePeerCount ?? 0),
            num_seeds: Number(s.seederCount ?? 0),
            num_leeches: Number(s.leecherCount ?? 0),
            num_downloaded: Number(s.downloadCount ?? 0),
            msg: typeof s.lastAnnounceResult === 'string' ? s.lastAnnounceResult : '',
          }
        })
      }

      if (type === 'deluge') {
        const res = await delugeRpc('core.get_torrent_status', [hash, ['trackers', 'tracker_status']])
        const trackers: Array<{ url?: string; tier?: number }> = res?.trackers ?? []
        const statusMsg = typeof res?.tracker_status === 'string' ? res.tracker_status : ''
        const isError = statusMsg.toLowerCase().includes('error')
        return trackers.map((tr, idx) => ({
          url: String(tr.url ?? ''),
          tier: Number(tr.tier ?? idx),
          status: isError ? TrackerStatus.NOT_WORKING : TrackerStatus.WORKING,
          num_peers: 0,
          num_seeds: 0,
          num_leeches: 0,
          num_downloaded: 0,
          msg: idx === 0 ? statusMsg : '',
        }))
      }

      // Flood / rTorrent
      const floodTrackers = await floodRequest<Array<{ url?: string }>>('get', `/torrents/${encodeURIComponent(hash)}/trackers`).catch(() => [])
      return (Array.isArray(floodTrackers) ? floodTrackers : []).map((tr, idx) => ({
        url: String(tr.url ?? ''),
        tier: idx,
        status: TrackerStatus.WORKING,
        num_peers: 0,
        num_seeds: 0,
        num_leeches: 0,
        num_downloaded: 0,
        msg: '',
      }))
    },

    async getTorrentProperties(hash: string): Promise<TorrentProperties> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.getTorrentProperties(hash)

      if (type === 'transmission') {
        const res = await transmissionRpc('torrent-get', {
          ids: [hash],
          fields: [
            'hashString',
            'name',
            'comment',
            'creator',
            'dateCreated',
            'addedDate',
            'doneDate',
            'downloadDir',
            'totalSize',
            'downloadedEver',
            'uploadedEver',
            'rateDownload',
            'rateUpload',
            'eta',
            'uploadRatio',
            'pieceSize',
            'pieceCount',
            'haveValid',
            'isPrivate',
            'secondsDownloading',
            'secondsSeeding',
            'peersConnected',
            'peersSendingToUs',
            'peersGettingFromUs',
          ],
        })
        const t = res.torrents?.[0] ?? {}
        const pieceSize = Number(t.pieceSize ?? 0)
        const haveValid = Number(t.haveValid ?? 0)
        return makeBaseTorrentProperties({
          hash,
          name: typeof t.name === 'string' ? t.name : hash,
          comment: typeof t.comment === 'string' ? t.comment : '',
          created_by: typeof t.creator === 'string' ? t.creator : '',
          creation_date: Number(t.dateCreated ?? 0),
          addition_date: Number(t.addedDate ?? 0),
          completion_date: Number(t.doneDate ?? 0),
          save_path: typeof t.downloadDir === 'string' ? t.downloadDir : '',
          total_size: Number(t.totalSize ?? 0),
          total_downloaded: Number(t.downloadedEver ?? 0),
          total_uploaded: Number(t.uploadedEver ?? 0),
          dl_speed: Number(t.rateDownload ?? 0),
          up_speed: Number(t.rateUpload ?? 0),
          eta: Number(t.eta ?? -1) < 0 ? 8640000 : Number(t.eta),
          share_ratio: Number(t.uploadRatio ?? 0),
          piece_size: pieceSize,
          pieces_num: Number(t.pieceCount ?? 0),
          pieces_have: pieceSize > 0 ? Math.floor(haveValid / pieceSize) : 0,
          private: Boolean(t.isPrivate),
          time_elapsed: Number(t.secondsDownloading ?? 0) + Number(t.secondsSeeding ?? 0),
          seeding_time: Number(t.secondsSeeding ?? 0),
          nb_connections: Number(t.peersConnected ?? 0),
          seeds: Number(t.peersSendingToUs ?? 0),
          peers: Number(t.peersGettingFromUs ?? 0),
        })
      }

      if (type === 'deluge') {
        const t = (await delugeRpc('core.get_torrent_status', [
          hash,
          [
            'name',
            'comment',
            'save_path',
            'total_size',
            'total_done',
            'total_uploaded',
            'download_payload_rate',
            'upload_payload_rate',
            'eta',
            'ratio',
            'piece_length',
            'num_pieces',
            'private',
            'time_added',
            'seeding_time',
            'active_time',
            'num_seeds',
            'total_seeds',
            'num_peers',
            'total_peers',
          ],
        ])) as Record<string, unknown>
        const pieceSize = Number(t?.piece_length ?? 0)
        const totalDone = Number(t?.total_done ?? 0)
        return makeBaseTorrentProperties({
          hash,
          name: typeof t?.name === 'string' ? t.name : hash,
          comment: typeof t?.comment === 'string' ? t.comment : '',
          save_path: typeof t?.save_path === 'string' ? t.save_path : '',
          total_size: Number(t?.total_size ?? 0),
          total_downloaded: totalDone,
          total_uploaded: Number(t?.total_uploaded ?? 0),
          dl_speed: Number(t?.download_payload_rate ?? 0),
          up_speed: Number(t?.upload_payload_rate ?? 0),
          eta: Number(t?.eta ?? 0) <= 0 ? 8640000 : Number(t?.eta),
          share_ratio: Number(t?.ratio ?? 0),
          piece_size: pieceSize,
          pieces_num: Number(t?.num_pieces ?? 0),
          pieces_have: pieceSize > 0 ? Math.floor(totalDone / pieceSize) : 0,
          private: Boolean(t?.private),
          addition_date: Number(t?.time_added ?? 0),
          seeding_time: Number(t?.seeding_time ?? 0),
          time_elapsed: Number(t?.active_time ?? 0),
          seeds: Number(t?.num_seeds ?? 0),
          seeds_total: Number(t?.total_seeds ?? 0),
          peers: Number(t?.num_peers ?? 0),
          peers_total: Number(t?.total_peers ?? 0),
        })
      }

      // Flood / rTorrent
      const details = await floodRequest<Record<string, unknown>>('get', `/torrents/${encodeURIComponent(hash)}/details`).catch((): Record<string, unknown> => ({}))
      return makeBaseTorrentProperties({
        hash,
        comment: typeof details?.comment === 'string' ? details.comment : '',
        creation_date: Number(details?.creationDate ?? 0),
        private: Boolean(details?.isPrivate),
      })
    },

    async syncTorrentPeers(hash: string, rid?: number): Promise<TorrentPeersResponse> {
      const type = activeType()
      if (type === 'qbittorrent') return qbitBase.syncTorrentPeers(hash, rid)

      const peersMap: Record<string, Peer> = {}

      if (type === 'transmission') {
        const res = await transmissionRpc('torrent-get', { ids: [hash], fields: ['peers'] })
        const peers: Array<Record<string, unknown>> = res.torrents?.[0]?.peers ?? []
        for (const p of peers) {
          const ip = typeof p.address === 'string' ? p.address : ''
          const port = Number(p.port ?? 0)
          if (!ip) continue
          const client = typeof p.clientName === 'string' ? p.clientName : ''
          peersMap[`${ip}:${port}`] = {
            ip,
            port,
            client,
            peer_id_client: client,
            connection: p.isUTP ? 'uTP' : 'BT',
            dl_speed: Number(p.rateToClient ?? 0),
            up_speed: Number(p.rateToPeer ?? 0),
            downloaded: 0,
            uploaded: 0,
            progress: Number(p.progress ?? 0),
            relevance: 1,
            files: '',
            flags: typeof p.flagStr === 'string' ? p.flagStr : '',
            flags_desc: '',
          }
        }
      } else if (type === 'deluge') {
        const res = await delugeRpc('core.get_torrent_status', [hash, ['peers']])
        const peers: Array<Record<string, unknown>> = res?.peers ?? []
        for (const p of peers) {
          const ipPort = typeof p.ip === 'string' ? p.ip : ''
          if (!ipPort) continue
          const lastColon = ipPort.lastIndexOf(':')
          const ip = lastColon > 0 ? ipPort.slice(0, lastColon) : ipPort
          const port = lastColon > 0 ? Number(ipPort.slice(lastColon + 1)) || 0 : 0
          const client = typeof p.client === 'string' ? p.client : ''
          peersMap[ipPort] = {
            ip,
            port,
            client,
            peer_id_client: client,
            connection: 'BT',
            country_code: typeof p.country === 'string' ? p.country : undefined,
            dl_speed: Number(p.down_speed ?? 0),
            up_speed: Number(p.up_speed ?? 0),
            downloaded: 0,
            uploaded: 0,
            progress: Number(p.progress ?? 0),
            relevance: 1,
            files: '',
            flags: '',
            flags_desc: '',
          }
        }
      } else {
        const floodPeers = await floodRequest<Array<Record<string, unknown>>>('get', `/torrents/${encodeURIComponent(hash)}/peers`).catch(() => [])
        for (const p of Array.isArray(floodPeers) ? floodPeers : []) {
          const ip = typeof p.address === 'string' ? p.address : ''
          const port = Number(p.port ?? 0)
          if (!ip) continue
          const client = typeof p.clientVersion === 'string' ? p.clientVersion : ''
          peersMap[`${ip}:${port}`] = {
            ip,
            port,
            client,
            peer_id_client: client,
            connection: p.isEncrypted ? 'BT (Enc)' : 'BT',
            country_code: typeof p.country === 'string' ? p.country : undefined,
            dl_speed: Number(p.downloadRate ?? 0),
            up_speed: Number(p.uploadRate ?? 0),
            downloaded: 0,
            uploaded: 0,
            progress: Number(p.completedPercent ?? 0) / 100,
            relevance: 1,
            files: '',
            flags: '',
            flags_desc: '',
          }
        }
      }

      return {
        full_update: true,
        rid: (rid ?? 0) + 1,
        peers: peersMap,
        show_flags: true,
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
