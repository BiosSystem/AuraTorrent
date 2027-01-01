<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import {
  CLIENT_TYPES,
  type DaemonConfig,
  getActiveDaemonId,
  getClientMeta,
  loadDaemons,
  normalizeDaemonUrl,
  saveDaemons,
  setActiveDaemonId,
  type TorrentClientType,
} from '@/helpers/daemons'
import qbit from '@/services/qbit'
import { testDaemonEndpoint } from '@/services/qbit/MultiClientAdapter'
import { useAppStore, useDashboardStore, useNavbarStore } from '@/stores'

const router = useRouter()
const appStore = useAppStore()
const dashboardStore = useDashboardStore()
const { uiMode } = storeToRefs(dashboardStore)
const { isDrawerOpen } = storeToRefs(useNavbarStore())

const servers = ref<DaemonConfig[]>(loadDaemons())
const activeServerId = ref<string>(getActiveDaemonId())
const switcherOpen = ref(false)
const manageDialogOpen = ref(false)

const editingId = ref<string | null>(null)
const formLabel = ref('')
const formUrl = ref('')
const formClientType = ref<TorrentClientType>('qbittorrent')
const formApiKey = ref('')
const testing = ref(false)
const testResult = ref<{ ok: boolean; message: string } | null>(null)

const activeServer = computed(() => servers.value.find(s => s.id === activeServerId.value) ?? servers.value[0])
const activeLabel = computed(() => activeServer.value?.label ?? 'Local Instance')
const activeClientMeta = computed(() => getClientMeta(activeServer.value?.clientType))
const selectedClientMeta = computed(() => getClientMeta(formClientType.value))

function toggleDrawer() {
  isDrawerOpen.value = !isDrawerOpen.value
}

function goHome() {
  void router.push({ name: 'dashboard' })
}

async function selectServer(server: DaemonConfig) {
  switcherOpen.value = false
  if (server.id === activeServerId.value) return

  // Attempt logout on the current server BEFORE changing baseURL so we don't strand on a dead host.
  try {
    await appStore.logout()
  } catch {
    // Ignore logout failures when switching away from an unreachable host.
  }

  activeServerId.value = server.id
  setActiveDaemonId(server.id)
  qbit.setBaseURL(server.url)
  qbit.setApiKey(server.apiKey ?? '')

  window.location.reload()
}

function resetForm() {
  editingId.value = null
  formLabel.value = ''
  formUrl.value = ''
  formClientType.value = 'qbittorrent'
  formApiKey.value = ''
  testResult.value = null
}

function openManageDialog() {
  switcherOpen.value = false
  resetForm()
  manageDialogOpen.value = true
}

function startEditServer(server: DaemonConfig) {
  editingId.value = server.id
  formLabel.value = server.label
  formUrl.value = server.url
  formClientType.value = server.clientType
  formApiKey.value = server.apiKey ?? ''
  testResult.value = null
}

async function runConnectionTest() {
  const url = normalizeDaemonUrl(formUrl.value, formClientType.value)
  if (!url && formClientType.value !== 'qbittorrent') {
    testResult.value = { ok: false, message: 'Enter your Seedbox / VPS endpoint URL first.' }
    return
  }
  testing.value = true
  testResult.value = null
  try {
    const res = await testDaemonEndpoint(url, formClientType.value, formApiKey.value)
    testResult.value = { ok: res.ok, message: res.message }
  } finally {
    testing.value = false
  }
}

function saveServer() {
  const label = formLabel.value.trim()
  const url = normalizeDaemonUrl(formUrl.value, formClientType.value)
  if (!label || (!url && editingId.value !== 'local')) {
    toast.error('Please enter both a server label and endpoint URL.')
    return
  }

  const entry: DaemonConfig = {
    id: editingId.value ?? `daemon-${Date.now()}`,
    label,
    url,
    clientType: formClientType.value,
    apiKey: formApiKey.value.trim() || undefined,
  }

  const previous = servers.value.find(s => s.id === editingId.value)
  if (previous) {
    servers.value = servers.value.map(s => (s.id === previous.id ? entry : s))
    toast.success(`Updated "${label}"`)
  } else {
    servers.value = [...servers.value, entry]
    toast.success(`Added "${label}"`)
  }

  saveDaemons(servers.value)
  resetForm()

  const connectionChanged = previous?.url !== entry.url || previous.clientType !== entry.clientType || previous.apiKey !== entry.apiKey
  if (entry.id === activeServerId.value && connectionChanged) {
    qbit.setBaseURL(entry.url)
    qbit.setApiKey(entry.apiKey ?? '')
    window.location.reload()
  }
}

function removeServer(id: string) {
  if (id === 'local') return
  servers.value = servers.value.filter(s => s.id !== id)
  saveDaemons(servers.value)
  if (editingId.value === id) resetForm()
  if (activeServerId.value === id) {
    const local = servers.value[0]
    if (local) void selectServer(local)
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
    e.preventDefault()
    switcherOpen.value = !switcherOpen.value
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <v-app-bar class="ios-padding">
    <v-app-bar-nav-icon @click="toggleDrawer" />

    <div class="title-wrapper cursor-pointer" @click="goHome">
      <span v-if="$vuetify.display.smAndUp" class="text-accent">Aura</span>
      <span v-if="$vuetify.display.smAndUp">Torrent</span>
    </div>

    <!-- Easy / Advanced UI Mode Toggle -->
    <div class="mode-toggle ml-2" role="group" aria-label="Dashboard mode">
      <button type="button" class="mode-toggle__btn" :class="{ 'mode-toggle__btn--active': uiMode === 'easy' }" @click="dashboardStore.setUiMode('easy')">
        <v-icon size="15">mdi-view-dashboard-outline</v-icon>
        <span class="d-none d-sm-inline">Easy</span>
      </button>
      <button type="button" class="mode-toggle__btn" :class="{ 'mode-toggle__btn--active': uiMode === 'advanced' }" @click="dashboardStore.setUiMode('advanced')">
        <v-icon size="15">mdi-tune-variant</v-icon>
        <span class="d-none d-sm-inline">Advanced</span>
      </button>
    </div>

    <!-- Multi-Daemon Seedbox / VPS Server Switcher (teleported v-menu so it is never clipped by v-app-bar) -->
    <v-menu v-if="$vuetify.display.mdAndUp" v-model="switcherOpen" location="bottom start" :offset="8">
      <template #activator="{ props: menuProps }">
        <button type="button" class="daemon-switcher ml-3" v-bind="menuProps">
          <span class="daemon-switcher__dot" :style="{ background: activeClientMeta.color, boxShadow: `0 0 8px ${activeClientMeta.color}` }" />
          <span class="daemon-switcher__label">{{ activeLabel }}</span>
          <span class="daemon-switcher__badge">{{ activeClientMeta.shortLabel }}</span>
          <v-icon size="15">mdi-chevron-down</v-icon>
        </button>
      </template>

      <v-card class="daemon-menu-card" min-width="270" max-width="340" elevation="12">
        <div class="px-3 pt-3 pb-1 text-overline text-muted">Seedbox &amp; VPS Servers</div>
        <v-list density="compact" class="py-1">
          <v-list-item v-for="server in servers" :key="server.id" :active="server.id === activeServerId" color="info" rounded="lg" @click="selectServer(server)">
            <template #prepend>
              <v-icon :icon="getClientMeta(server.clientType).icon" :color="getClientMeta(server.clientType).color" size="18" />
            </template>
            <v-list-item-title class="font-weight-medium">{{ server.label }}</v-list-item-title>
            <v-list-item-subtitle class="text-caption">{{ server.url || 'Same-origin (api/v2)' }}</v-list-item-subtitle>
            <template #append>
              <v-chip size="x-small" variant="tonal" :color="server.id === activeServerId ? 'accent' : undefined">
                {{ getClientMeta(server.clientType).shortLabel }}
              </v-chip>
            </template>
          </v-list-item>
        </v-list>
        <v-divider />
        <div class="pa-2">
          <v-btn block size="small" variant="tonal" color="accent" prepend-icon="mdi-server-plus" @click="openManageDialog"> Manage Seedbox / VPS Servers </v-btn>
        </div>
      </v-card>
    </v-menu>

    <ActiveFilters />

    <TorrentSearchbar v-if="$vuetify.display.lgAndUp" bg-color="background" class="px-6" />
    <v-spacer v-else />

    <TopContainer />

    <v-dialog v-model="manageDialogOpen" max-width="640">
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-server-network" class="mr-2" color="accent" />
          Seedbox &amp; VPS Server Manager
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" @click="manageDialogOpen = false" />
        </v-card-title>

        <v-card-text>
          <v-list density="compact" class="mb-4">
            <v-list-item v-for="server in servers" :key="server.id" :title="server.label" :subtitle="server.url || 'Same-origin (api/v2)'" rounded="lg">
              <template #prepend>
                <v-icon :icon="getClientMeta(server.clientType).icon" :color="getClientMeta(server.clientType).color" />
              </template>
              <template #append>
                <v-chip size="x-small" variant="tonal" class="mr-2">{{ getClientMeta(server.clientType).shortLabel }}</v-chip>
                <v-btn v-if="server.id !== activeServerId" size="x-small" variant="tonal" color="info" class="mr-1" @click="selectServer(server)">Connect</v-btn>
                <v-btn icon="mdi-pencil" size="x-small" variant="text" @click="startEditServer(server)" />
                <v-btn v-if="server.id !== 'local'" icon="mdi-delete" size="x-small" variant="text" color="error" @click="removeServer(server.id)" />
              </template>
            </v-list-item>
          </v-list>

          <v-divider class="mb-4" />
          <div class="d-flex align-center justify-space-between mb-3">
            <div class="text-subtitle-2">{{ editingId ? 'Edit Server Connection' : 'Add Seedbox / VPS Server' }}</div>
            <v-btn v-if="editingId" size="x-small" variant="text" @click="resetForm">Cancel Edit</v-btn>
          </div>

          <v-select v-model="formClientType" :items="CLIENT_TYPES" item-title="label" item-value="value" label="Torrent Client" density="compact" variant="outlined" class="mb-2" />

          <v-text-field v-model="formLabel" label="Server Name (e.g. Ultra.cc Seedbox, Hetzner VPS)" density="compact" variant="outlined" class="mb-2" />

          <v-text-field
            v-model="formUrl"
            :label="`Endpoint URL (auto-appends ${selectedClientMeta.defaultPath} if omitted)`"
            :placeholder="selectedClientMeta.placeholder"
            density="compact"
            variant="outlined"
            class="mb-2" />

          <v-text-field
            v-if="formClientType === 'qbittorrent'"
            v-model="formApiKey"
            label="API Key (optional, qBittorrent 5.2+)"
            density="compact"
            variant="outlined"
            type="password"
            class="mb-2" />

          <v-alert v-if="testResult" :type="testResult.ok ? 'success' : 'error'" variant="tonal" density="compact" class="mb-3">
            {{ testResult.message }}
          </v-alert>

          <v-alert type="info" variant="tonal" density="compact">
            Supports <strong>qBittorrent</strong>, <strong>Transmission</strong>, <strong>Deluge</strong>, and <strong>rTorrent / Flood</strong> on Seedboxes, VPS, and Cloud hosts.
            Cross-origin servers require CORS headers or a reverse proxy on your host.
          </v-alert>
        </v-card-text>

        <v-card-actions class="flex-wrap ga-2">
          <v-btn variant="outlined" color="info" prepend-icon="mdi-lan-connect" :loading="testing" @click="runConnectionTest">Test Connection</v-btn>
          <v-spacer />
          <v-btn variant="text" @click="manageDialogOpen = false">Close</v-btn>
          <v-btn color="accent" variant="tonal" :prepend-icon="editingId ? 'mdi-content-save' : 'mdi-plus'" @click="saveServer">
            {{ editingId ? 'Save Changes' : 'Add Server' }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-app-bar>
</template>

<style scoped lang="scss">
.title-wrapper {
  display: inline-flex;
  width: min-content;
  padding: 0.4em;
  align-items: center;
  font-size: larger;
  font-weight: 700;
}

.mode-toggle {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.09);
  gap: 2px;
}

.mode-toggle__btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.65);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    color 0.16s ease;

  &:hover {
    color: #fff;
  }

  &--active {
    background: color-mix(in oklch, var(--aura-accent, #00ff72) 18%, rgba(255, 255, 255, 0.06));
    color: var(--aura-accent, #00ff72);
  }
}

.daemon-switcher {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 11px;
  background: rgba(0, 212, 255, 0.08);
  border: 1px solid rgba(0, 212, 255, 0.22);
  color: #e2f6ff;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    background: rgba(0, 212, 255, 0.15);
    border-color: rgba(0, 212, 255, 0.42);
  }

  &__label {
    max-width: 130px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__badge {
    font-size: 0.66rem;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.09);
    color: rgba(255, 255, 255, 0.82);
  }
}

.daemon-menu-card {
  border: 1px solid rgba(0, 212, 255, 0.22) !important;
  background: rgba(11, 15, 26, 0.96) !important;
}
</style>
