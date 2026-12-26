import { describe, expect, it } from 'vitest'
import { buildSmartSummary } from './smartSummary'
import { ConnectionStatus } from '@/constants/qbit'
import { TorrentState } from '@/constants/vuetorrent'
import type { Torrent } from '@/types/vuetorrent'

function makeTorrent(overrides: Partial<Torrent>): Torrent {
  return {
    hash: 'h1',
    name: 'Sample Torrent',
    state: TorrentState.DOWNLOADING,
    progress: 0.5,
    dlspeed: 0,
    upspeed: 0,
    eta: 8_640_000,
    completed_on: 0,
    ratio: 1,
    size: 1_000_000_000,
    uploaded: 0,
    ...overrides,
  } as Torrent
}

describe('buildSmartSummary', () => {
  it('handles an empty library cleanly', () => {
    const res = buildSmartSummary([], undefined)
    expect(res.counts.total).toBe(0)
    expect(res.isHealthy).toBe(true)
    expect(res.pulseHeadline).toContain('No torrents yet')
  })

  it('identifies top downloader, top uploader, finishing soonest, and recently completed', () => {
    const torrents = [
      makeTorrent({ hash: 'a', name: 'Slow DL', state: TorrentState.DOWNLOADING, dlspeed: 500_000, eta: 600, progress: 0.4 }),
      makeTorrent({ hash: 'b', name: 'Fast DL', state: TorrentState.DOWNLOADING, dlspeed: 12_000_000, eta: 120, progress: 0.8 }),
      makeTorrent({ hash: 'c', name: 'Top Seeder', state: TorrentState.UPLOADING, upspeed: 8_000_000, progress: 1, completed_on: 1_700_000_500 }),
      makeTorrent({ hash: 'd', name: 'Older Done', state: TorrentState.UL_STALLED, progress: 1, completed_on: 1_700_000_100 }),
    ]

    const res = buildSmartSummary(torrents, {
      dl_info_speed: 12_500_000,
      up_info_speed: 8_000_000,
      free_space_on_disk: 500 * 1024 ** 3,
      connection_status: ConnectionStatus.CONNECTED,
    })

    expect(res.counts.downloading).toBe(2)
    expect(res.counts.seeding).toBe(2)
    expect(res.counts.completed).toBe(2)
    expect(res.topDownloader?.hash).toBe('b')
    expect(res.topUploader?.hash).toBe('c')
    expect(res.finishingSoonest?.hash).toBe('b')
    expect(res.recentlyCompleted.map(t => t.hash)).toEqual(['c', 'd'])
    expect(res.isHealthy).toBe(true)
    expect(res.pulseHeadline).toContain('Downloading 2 torrents')
  })

  it('surfaces errors, stalled downloads, firewalled status, and low disk anomalies', () => {
    const torrents = [
      makeTorrent({ hash: 'e', name: 'Broken', state: TorrentState.ERROR, progress: 0.2 }),
      makeTorrent({ hash: 's', name: 'Stuck', state: TorrentState.DL_STALLED, progress: 0.1 }),
    ]

    const res = buildSmartSummary(torrents, {
      connection_status: ConnectionStatus.FIREWALLED,
      free_space_on_disk: 5 * 1024 ** 3,
    })

    expect(res.isHealthy).toBe(false)
    expect(res.anomalies.map(a => a.id)).toEqual(['errored', 'stalled', 'firewalled', 'low-disk'])
  })
})
