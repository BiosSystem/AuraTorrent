import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import EasyDashboard from './EasyDashboard.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentStore } from '@/stores'

it('Easy Mode pauses and resumes through the torrent store', async () => {
  const wrapper = shallowMount(EasyDashboard, { global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
  const store = useTorrentStore()
  const vm = wrapper.vm as unknown as { pauseOrResumeAll: () => Promise<void>; pauseSingle: (torrent: { hash: string; name: string }) => Promise<void> }

  await vm.pauseOrResumeAll()
  await vm.pauseSingle({ hash: 'a', name: 'A' })

  expect(store.resumeAllTorrents).toHaveBeenCalledOnce()
  expect(store.pauseTorrents).toHaveBeenCalledWith(['a'])
})
