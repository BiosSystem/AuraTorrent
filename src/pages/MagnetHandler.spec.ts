import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import MagnetHandler from './MagnetHandler.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useAddTorrentStore } from '@/stores'

// The router hands over the parameter already decoded.
const magnet = 'magnet:?xt=urn:btih:abc&dn=100%&tr=https%3A%2F%2Ft.test%2Fann%3Fpasskey%3DK%26uid%3D7'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { url: magnet } }),
  useRouter: () => ({ push: vi.fn() }),
}))

it('passes the magnet link on unchanged', () => {
  shallowMount(MagnetHandler, { global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
  expect(useAddTorrentStore().pushTorrentToQueue).toHaveBeenCalledWith(magnet)
})
