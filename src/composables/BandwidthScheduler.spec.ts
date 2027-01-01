import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useBandwidthScheduler } from './BandwidthScheduler'
import { TorrentState } from '@/constants/vuetorrent'
import { createEmptyScheduleMatrix, loadStoppedHashes, saveBandwidthSchedule, type ScheduleMode } from '@/helpers/bandwidthScheduler'
import { setActiveDaemonId } from '@/helpers/daemons'

const app = { isAuthenticated: true, toggleAlternativeMode: vi.fn() }
const maindata = { serverState: { use_alt_speed_limits: false } }
const torrents = {
  torrents: [] as { hash: string; state: TorrentState }[],
  pauseTorrents: vi.fn(() => Promise.resolve()),
  resumeTorrents: vi.fn(() => Promise.resolve()),
}

vi.mock('@/stores', () => ({
  useAppStore: () => app,
  useMaindataStore: () => maindata,
  useTorrentStore: () => torrents,
}))

function setMode(mode: ScheduleMode, enabled = true) {
  saveBandwidthSchedule(
    createEmptyScheduleMatrix().map(row => row.map(() => mode)),
    enabled
  )
}

describe('useBandwidthScheduler', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    torrents.torrents = [
      { hash: 'running', state: TorrentState.DOWNLOADING },
      { hash: 'seeding', state: TorrentState.UPLOADING },
      { hash: 'paused-by-user', state: TorrentState.DL_STOPPED },
      { hash: 'broken', state: TorrentState.ERROR },
    ]
  })

  it('resumes only what it stopped, also after a page reload', async () => {
    setMode(2)
    await useBandwidthScheduler().evaluate()
    expect(torrents.pauseTorrents).toHaveBeenCalledWith(['running', 'seeding'])

    setMode(0)
    await useBandwidthScheduler().evaluate()
    expect(torrents.resumeTorrents).toHaveBeenCalledExactlyOnceWith(['running', 'seeding'])
    expect(loadStoppedHashes()).toEqual([])
  })

  it('keeps the list over a reload inside the Stop hour and skips torrents deleted since', async () => {
    setMode(2)
    await useBandwidthScheduler().evaluate()
    torrents.torrents = [{ hash: 'running', state: TorrentState.DL_STOPPED }]
    await useBandwidthScheduler().evaluate()

    setMode(1)
    await useBandwidthScheduler().evaluate()
    expect(app.toggleAlternativeMode).toHaveBeenCalledOnce()
    expect(torrents.resumeTorrents).toHaveBeenCalledExactlyOnceWith(['running'])
  })

  it('resumes what it stopped when the schedule is switched off', async () => {
    setMode(2)
    const scheduler = useBandwidthScheduler()
    await scheduler.evaluate()
    setMode(2, false)
    await scheduler.evaluate()
    expect(torrents.resumeTorrents).toHaveBeenCalledExactlyOnceWith(['running', 'seeding'])
    expect(app.toggleAlternativeMode).not.toHaveBeenCalled()
  })

  it('keeps the list of each server apart', async () => {
    setMode(2)
    await useBandwidthScheduler().evaluate()
    setActiveDaemonId('other')
    setMode(0)
    await useBandwidthScheduler().evaluate()
    expect(torrents.resumeTorrents).not.toHaveBeenCalled()

    setActiveDaemonId('local')
    await useBandwidthScheduler().evaluate()
    expect(torrents.resumeTorrents).toHaveBeenCalledOnce()
  })

  it('tries again after a failed call', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setMode(2)
    const scheduler = useBandwidthScheduler()
    torrents.pauseTorrents.mockRejectedValueOnce(new Error('offline'))
    await scheduler.evaluate()
    await scheduler.evaluate()
    await scheduler.evaluate()
    expect(torrents.pauseTorrents).toHaveBeenCalledTimes(2)
  })
})
