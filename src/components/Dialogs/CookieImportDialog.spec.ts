import { createTestingPinia } from '@pinia/testing'
import { shallowMount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import CookieImportDialog from './CookieImportDialog.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import type { Cookie } from '@/types/vuetorrent'

const wrapper = shallowMount(CookieImportDialog, { props: { guid: 'a' }, global: { plugins: [i18n, vuetify, createTestingPinia({ createSpy: vi.fn })] } })
const vm = wrapper.vm as unknown as { cookieString: string; readNetscape: () => Cookie[]; readHeader: () => Cookie[] }

it('imports HttpOnly cookies and skips comments', () => {
  vm.cookieString = ['# Netscape HTTP Cookie File', '#HttpOnly_.t.test\tTRUE\t/\tTRUE\t1900000000\tsid\tabc', '.t.test\tTRUE\t/\tFALSE\t1900000000\tlang\ten'].join('\n')
  expect(vm.readNetscape().map(c => [c.domain, c.name, c.value])).toEqual([
    ['.t.test', 'sid', 'abc'],
    ['.t.test', 'lang', 'en'],
  ])
})

it('keeps equals signs inside header values', () => {
  vm.cookieString = 'sid=abc==; lang=en;'
  expect(vm.readHeader().map(c => [c.name, c.value])).toEqual([
    ['sid', 'abc=='],
    ['lang', 'en'],
  ])
})
