import { acceptHMRUpdate, defineStore } from 'pinia'
import { computed, ref } from 'vue'
import qbit from '@/services/qbit'
import { BuildInfo } from '@/types/qbit/models'

function compareSemver(current: string, required: string): number {
  function parse(v: string) {
    return v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map(part => {
        const match = /^\d+/.exec(part)
        return match ? Number(match[0]) : 0
      })
  }

  const a = parse(current)
  const b = parse(required)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

export const useAppStore = defineStore('app', () => {
  const isAuthenticated = ref(false)
  const version = ref('0.0.0')
  const buildInfo = ref<BuildInfo>()

  const usesQbit5 = computed(() => isFeatureAvailable('5'))
  const usesLibtorrent1 = computed(() => compareSemver(buildInfo.value?.libtorrent ?? '0', '1') >= 0 && !usesLibtorrent2.value)
  const usesLibtorrent2 = computed(() => compareSemver(buildInfo.value?.libtorrent ?? '0', '2') >= 0)

  async function fetchAuthStatus() {
    const ver: string | false = await qbit.getVersion().catch(() => false)
    const auth_status = ver !== false
    await setAuthStatus(auth_status, ver || undefined)
    return auth_status
  }

  async function setAuthStatus(val: boolean, ver?: string) {
    isAuthenticated.value = val

    if (val) {
      version.value = ver || (await qbit.getVersion())
      buildInfo.value = await qbit.getBuildInfo()
    } else {
      version.value = '0.0.0'
      buildInfo.value = undefined
    }
  }

  function isFeatureAvailable(required_version?: string) {
    if (!required_version) return true
    return compareSemver(version.value, required_version) >= 0
  }

  async function login(username: string, password: string) {
    const response = await qbit.login({ username, password })
    await setAuthStatus(response.status < 300 && response.status >= 200)
    return response
  }

  async function logout() {
    try {
      await qbit.logout()
    } finally {
      qbit.setApiKey('')
      await setAuthStatus(false)
      if (typeof window !== 'undefined' && 'caches' in window) {
        void caches
          .keys()
          .then(keys => Promise.all(keys.filter(k => !k.includes('workbox-precache')).map(k => caches.delete(k))))
          .catch(() => {})
      }
    }
  }

  async function toggleAlternativeMode() {
    return await qbit.toggleSpeedLimitsMode()
  }

  async function shutdownQbit() {
    return await qbit.shutdownApp()
  }

  async function sendTestEmail() {
    return await qbit.sendTestEmail()
  }

  return {
    isAuthenticated,
    version,
    buildInfo,
    usesQbit5,
    usesLibtorrent1,
    usesLibtorrent2,
    fetchAuthStatus,
    setAuthStatus,
    isFeatureAvailable,
    shutdownQbit,
    sendTestEmail,
    login,
    logout,
    toggleAlternativeMode,
    $reset: async () => {
      buildInfo.value = undefined
      version.value = '0.0.0'
      await logout()
    },
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAppStore, import.meta.hot))
}
