import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import General from './General.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'

it('registers a magnet link that works from every settings tab', () => {
  const registerProtocolHandler = vi.fn()
  Object.assign(navigator, { registerProtocolHandler })
  location.hash = '#/settings/vuetorrent/general'

  const wrapper = shallowMount(General, { global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
  ;(wrapper.vm as unknown as { registerMagnetHandler: () => void }).registerMagnetHandler()

  expect(registerProtocolHandler).toHaveBeenCalledWith('magnet', `${location.origin}${location.pathname}#/magnet/%s`)
})
