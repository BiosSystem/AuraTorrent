import axios from 'axios'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMultiClientProvider } from './MultiClientAdapter'
import QBitProvider from './QbitProvider'
import { TorrentState } from '@/constants/qbit'
import { saveDaemons, setActiveDaemonId, type TorrentClientType } from '@/helpers/daemons'

const requests: { url?: string; data: any }[] = []
let reply: unknown

function makeProvider(clientType: TorrentClientType) {
  saveDaemons([{ id: 'seedbox', label: 'Seedbox', url: 'https://seedbox.test', clientType }])
  setActiveDaemonId('seedbox')
  return createMultiClientProvider(QBitProvider.getInstance())
}

describe('createMultiClientProvider', () => {
  const file = new File(['d4:infoe'], 'a.torrent')

  beforeEach(() => {
    localStorage.clear()
    requests.length = 0
    axios.defaults.adapter = config => {
      requests.push({ url: config.url, data: config.data && JSON.parse(config.data) })
      return Promise.resolve({ status: 200, statusText: 'OK', data: reply, headers: {}, config })
    }
  })

  it('sends .torrent files to Deluge', async () => {
    reply = { result: 'hash', error: null }
    await makeProvider('deluge').addTorrents([file], '', { savepath: '/data' })
    expect(requests).toHaveLength(1)
    expect(requests[0].data).toMatchObject({ method: 'core.add_torrent_file', params: ['a.torrent', btoa('d4:infoe'), { download_location: '/data' }] })
  })

  it('sends .torrent files to Flood', async () => {
    reply = {}
    await makeProvider('flood').addTorrents([file], '', { savepath: '/data', paused: true })
    expect(requests).toEqual([{ url: 'https://seedbox.test/torrents/add-files', data: { files: [btoa('d4:infoe')], destination: '/data', start: false } }])
  })

  it('throws the reason when Transmission reports a failure with HTTP 200', async () => {
    const provider = makeProvider('transmission')
    reply = { result: 'invalid or corrupt torrent file' }
    await expect(provider.addTorrents([file], '')).rejects.toThrow('invalid or corrupt torrent file')
    reply = { result: 'success', arguments: {} }
    await expect(provider.addTorrents([file], '')).resolves.toBeUndefined()
  })

  // The scheduler does not stop torrents in the error state, so a running one must not be reported as such.
  async function states(clientType: TorrentClientType) {
    const { torrents } = await makeProvider(clientType).getMaindata()
    return Object.fromEntries(Object.entries(torrents ?? {}).map(([hash, t]) => [hash, t.state]))
  }

  it('reports a Transmission torrent with a tracker problem as running', async () => {
    const torrents = [
      { hashString: 'warning', status: 4, error: 1 },
      { hashString: 'tracker-error', status: 6, error: 2 },
      { hashString: 'paused', status: 0, error: 2 },
      { hashString: 'local-error', status: 0, error: 3 },
    ]
    reply = { result: 'success', arguments: { torrents } }
    expect(await states('transmission')).toEqual({
      warning: TorrentState.DOWNLOADING,
      'tracker-error': TorrentState.UPLOADING,
      paused: TorrentState.STOPPED_DL,
      'local-error': TorrentState.ERROR,
    })
  })

  it('reports a Flood torrent with an error that still runs as running', async () => {
    reply = { torrents: { down: { status: ['downloading', 'error', 'active'] }, up: { status: ['error', 'seeding'] }, broken: { status: ['stopped', 'error'] } } }
    expect(await states('flood')).toEqual({ down: TorrentState.DOWNLOADING, up: TorrentState.UPLOADING, broken: TorrentState.ERROR })
  })
})
