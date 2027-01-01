import { shallowMount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppStore, useTorrentStore } from '.'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

const qbit = vi.hoisted(() => ({
  pauseAllTorrents: vi.fn(),
  resumeAllTorrents: vi.fn(),
  stopAllTorrents: vi.fn(),
  startAllTorrents: vi.fn(),
  pauseTorrents: vi.fn(),
  stopTorrents: vi.fn(),
}))

vi.mock('@/services/qbit', () => ({ default: qbit }))

function setup(version: string) {
  let store!: ReturnType<typeof useTorrentStore>
  const component = {
    setup() {
      useAppStore().version = version
      store = useTorrentStore()
      return () => null
    },
  }
  shallowMount(component, { global: { plugins: [i18n, vuetify, createPinia()] } })
  return store
}

describe('stores/torrents pause and resume', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uses stop and start on qBittorrent 5', async () => {
    const store = setup('v5.1.0')
    await store.pauseAllTorrents()
    await store.resumeAllTorrents()
    await store.pauseTorrents(['a'])

    expect(qbit.stopAllTorrents).toHaveBeenCalledOnce()
    expect(qbit.startAllTorrents).toHaveBeenCalledOnce()
    expect(qbit.stopTorrents).toHaveBeenCalledWith(['a'])
    expect(qbit.pauseAllTorrents).not.toHaveBeenCalled()
  })

  it('uses pause and resume on qBittorrent 4', async () => {
    const store = setup('v4.6.7')
    await store.pauseAllTorrents()
    await store.resumeAllTorrents()
    await store.pauseTorrents(['a'])

    expect(qbit.pauseAllTorrents).toHaveBeenCalledOnce()
    expect(qbit.resumeAllTorrents).toHaveBeenCalledOnce()
    expect(qbit.pauseTorrents).toHaveBeenCalledWith(['a'])
    expect(qbit.stopAllTorrents).not.toHaveBeenCalled()
  })
})
