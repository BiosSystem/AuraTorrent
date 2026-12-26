import { createApp } from 'vue'
import 'unfonts.css' // eslint-disable-line import/no-unresolved -- Import generated at build-time by unplugin-fonts Vite plugin
import './styles/styles.scss'
import Vue3Toastify from 'vue3-toastify'
import App from './App.vue'
import i18n from './plugins/i18n'
import pinia from './plugins/pinia'
import router from './plugins/router'
import toastifyOptions from './plugins/toastify'
import vuetify from './plugins/vuetify'

const app = createApp(App)

if (typeof window !== 'undefined') {
  window.addEventListener('error', event => {
    if (event.message?.includes('ResizeObserver loop')) {
      event.stopImmediatePropagation()
    }
  })
}

console.info('%c AuraTorrent Initialized - Bios-System ', 'background: #222; color: #bada55')

app.config.performance = true

app.use(router).use(vuetify).use(i18n).use(Vue3Toastify, toastifyOptions).use(pinia).mount('#app')
