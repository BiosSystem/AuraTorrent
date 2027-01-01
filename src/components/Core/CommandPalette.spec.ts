import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import CommandPalette from './CommandPalette.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useTorrentStore } from '@/stores'

type Palette = { staticCommands: { id: string; action: () => void | Promise<void> }[] }

it('the command palette pauses and resumes through the torrent store', async () => {
  const wrapper = shallowMount(CommandPalette, { global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
  const store = useTorrentStore()
  const { staticCommands } = wrapper.vm as unknown as Palette

  await staticCommands.find(c => c.id === 'act-pause-all')!.action()
  await staticCommands.find(c => c.id === 'act-resume-all')!.action()

  expect(store.pauseAllTorrents).toHaveBeenCalledOnce()
  expect(store.resumeAllTorrents).toHaveBeenCalledOnce()
})
