import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import Navbar from './Navbar.vue'
import { type DaemonConfig, saveDaemons, setActiveDaemonId } from '@/helpers/daemons'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

const qbit = vi.hoisted(() => ({ setBaseURL: vi.fn(), setApiKey: vi.fn() }))

vi.mock('@/services/qbit', () => ({ default: qbit }))

const home: DaemonConfig = { id: 'home', label: 'Home', url: 'https://old.test/api/v2', clientType: 'qbittorrent' }
const vps: DaemonConfig = { ...home, id: 'vps', label: 'VPS' }

function edit(server: DaemonConfig, change: { formUrl?: string; formLabel?: string }) {
  const wrapper = shallowMount(Navbar, { global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
  const vm = wrapper.vm as unknown as { startEditServer: (s: DaemonConfig) => void; saveServer: () => void }
  vm.startEditServer(server)
  Object.assign(vm, change)
  vm.saveServer()
}

beforeEach(() => {
  vi.clearAllMocks()
  saveDaemons([home, vps])
  setActiveDaemonId('home')
  // jsdom cannot reload a page and only logs that.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it('uses the new address of the active server at once', () => {
  edit(home, { formUrl: 'https://new.test' })
  expect(qbit.setBaseURL).toHaveBeenCalledWith('https://new.test/api/v2')
  expect(qbit.setApiKey).toHaveBeenCalledWith('')
})

it('leaves the connection alone for a new label or another server', () => {
  edit(home, { formLabel: 'Attic' })
  edit(vps, { formUrl: 'https://new.test' })
  expect(qbit.setBaseURL).not.toHaveBeenCalled()
})
