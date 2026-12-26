<script setup lang="ts">
import { computed, onMounted, reactive, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import AutofillableField from '@/components/Core/AutofillableField.vue'
import PasswordField from '@/components/Core/PasswordField.vue'
import { useI18nUtils } from '@/composables'
import { setActiveDaemonId } from '@/helpers/daemons'
import qbit from '@/services/qbit'
import { useAppStore } from '@/stores'
import { LoginPayload } from '@/types/qbit/payloads'

const { t } = useI18nUtils()
const router = useRouter()
const route = useRoute()

const appStore = useAppStore()

const useApiKeyMode = ref(false)
const rememberApiKey = ref(false)
const apiKeyInput = ref('')
const activeServerUrl = ref(qbit.getBaseURL())
const isRemoteServer = computed(() => activeServerUrl.value.length > 0)

const loginForm = reactive<LoginPayload>({
  username: '',
  password: '',
})

async function login() {
  if (useApiKeyMode.value) {
    const key = apiKeyInput.value.trim()
    if (!key) {
      toast.error('Please enter a qBittorrent 5.2+ API key.')
      return
    }
    qbit.setApiKey(key, rememberApiKey.value)
    const ok = await appStore.fetchAuthStatus()
    if (ok) {
      toast.success(t('login.success'))
      redirectOnSuccess()
    } else {
      qbit.setApiKey('')
      toast.error(t('login.error'))
    }
    return
  }

  qbit.setApiKey('')
  const response = await appStore.login(loginForm.username, loginForm.password)

  if (appStore.isAuthenticated) {
    toast.success(t('login.success'))
    redirectOnSuccess()
  } else {
    let message = t('login.error')
    message += `\nError code: ${response.status} (${response.data})`
    toast.error(message)
  }
}

function resetToLocalServer() {
  qbit.setBaseURL('')
  qbit.setApiKey('')
  setActiveDaemonId('local')
  activeServerUrl.value = ''
  toast.info('Switched back to Local Instance')
}

function redirectOnSuccess() {
  const redirect = route.query.redirect as string | undefined
  // Only allow relative paths, reject absolute URLs and protocol-relative paths
  // to prevent open redirect attacks (e.g. ?redirect=https://evil.com)
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
    void router.push(redirect)
  } else {
    void router.push({ name: 'dashboard' })
  }
}

onMounted(() => {
  // Auto-login via URL query params (?username=&password=) was removed:
  // credentials in URLs are stored in browser history and server access logs.
})

watchEffect(() => {
  if (appStore.isAuthenticated) {
    redirectOnSuccess()
  }
})
</script>

<template>
  <v-container class="fill-height d-flex justify-center align-center">
    <v-card
      class="mx-auto pa-4 elevation-10"
      rounded="xl"
      min-width="320"
      max-width="450"
      width="100%"
      style="background: rgba(var(--v-theme-surface), 0.8); backdrop-filter: blur(var(--aura-blur, 16px))">
      <div class="text-center mb-4">
        <v-card-title class="text-h4 font-weight-bold text-accent">{{ t('login.title') }}</v-card-title>
        <v-card-subtitle class="text-h6 mt-1">{{ t('login.subtitle') }}</v-card-subtitle>
        <v-chip v-if="isRemoteServer" size="small" color="info" variant="tonal" class="mt-2">
          {{ activeServerUrl }}
        </v-chip>
      </div>
      <v-card-text>
        <form @submit.prevent="login">
          <template v-if="!useApiKeyMode">
            <AutofillableField
              id="username"
              v-model="loginForm.username"
              :title="t('login.username')"
              autocomplete="username"
              autofocus
              name="username"
              prepend-icon="mdi-account"
              @submit="login" />
            <PasswordField
              id="password"
              v-model="loginForm.password"
              :title="t('login.password')"
              autocomplete="current-password"
              name="password"
              prepend-icon="mdi-lock"
              @submit="login" />
          </template>
          <template v-else>
            <PasswordField id="apikey" v-model="apiKeyInput" title="API Key (qBittorrent 5.2+)" autocomplete="off" name="apikey" prepend-icon="mdi-key" @submit="login" />
            <v-checkbox v-model="rememberApiKey" density="compact" hide-details label="Remember API key on this device (otherwise session-only)" />
          </template>
        </form>
        <div class="d-flex justify-space-between align-center mt-1">
          <v-btn variant="text" size="small" color="primary" @click="useApiKeyMode = !useApiKeyMode">
            {{ useApiKeyMode ? 'Use Username & Password' : 'Login with API Key' }}
          </v-btn>
          <v-btn v-if="isRemoteServer" variant="text" size="small" color="warning" @click="resetToLocalServer"> Reset to Local </v-btn>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="elevated" block color="accent" @click="login">
          {{ t('login.submit') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-container>
</template>
