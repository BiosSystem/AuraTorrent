<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import ActiveFilters from './TopWidgets/ActiveFilters.vue'
import TopContainer from './TopWidgets/TopContainer.vue'
import TorrentSearchbar from '@/components/TorrentSearchbar.vue'
import { type DaemonConfig, getActiveDaemonId, loadDaemons, saveDaemons, setActiveDaemonId } from '@/helpers/daemons'
import qbit from '@/services/qbit'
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

const newLabel = ref('')
const newUrl = ref('')
const newApiKey = ref('')

const activeLabel = computed(() => servers.value.find(s => s.id === activeServerId.value)?.label ?? 'Local Instance')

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

function openManageDialog() {
  switcherOpen.value = false
  manageDialogOpen.value = true
}

function addServer() {
  const label = newLabel.value.trim()
  const url = newUrl.value.trim()
  if (!label || !url) {
    toast.error('Please enter both a server label and API URL.')
    return
  }
  const daemon: DaemonConfig = {
    id: `daemon-${Date.now()}`,
    label,
    url,
    apiKey: newApiKey.value.trim() || undefined,
  }
  servers.value = [...servers.value, daemon]
  saveDaemons(servers.value)
  newLabel.value = ''
  newUrl.value = ''
  newApiKey.value = ''
  toast.success(`Added server "${label}"`)
}

function removeServer(id: string) {
  if (id === 'local') return
  servers.value = servers.value.filter(s => s.id !== id)
  saveDaemons(servers.value)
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

    <!-- Multi-Daemon Server Switcher -->
    <div v-if="$vuetify.display.mdAndUp" class="daemon-switcher ml-4" @click="switcherOpen = !switcherOpen">
      <span class="daemon-switcher__dot" />
      {{ activeLabel }}
      <v-icon size="14" class="ml-1">mdi-chevron-down</v-icon>

      <div v-if="switcherOpen" class="daemon-menu">
        <div
          v-for="server in servers"
          :key="server.id"
          class="daemon-menu__item"
          :class="{ 'daemon-menu__item--active': server.id === activeServerId }"
          @click.stop="selectServer(server)">
          <span class="daemon-menu__dot" :class="server.id === activeServerId ? 'daemon-menu__dot--active' : ''" />
          {{ server.label }}
        </div>
        <v-divider class="my-1" />
        <div class="daemon-menu__item" @click.stop="openManageDialog">
          <v-icon size="15">mdi-server-plus</v-icon>
          Manage Servers…
        </div>
      </div>
    </div>

    <ActiveFilters />

    <TorrentSearchbar v-if="$vuetify.display.lgAndUp" bg-color="background" class="px-6" />
    <v-spacer v-else />

    <TopContainer />

    <v-dialog v-model="manageDialogOpen" max-width="560">
      <v-card>
        <v-card-title class="d-flex align-center">
          <v-icon icon="mdi-server-network" class="mr-2" color="accent" />
          Manage qBittorrent Daemons
          <v-spacer />
          <v-btn icon="mdi-close" variant="text" @click="manageDialogOpen = false" />
        </v-card-title>
        <v-card-text>
          <v-list density="compact" class="mb-4">
            <v-list-item v-for="server in servers" :key="server.id" :title="server.label" :subtitle="server.url || 'Same-origin (api/v2)'">
              <template #append>
                <v-btn v-if="server.id !== 'local'" icon="mdi-delete" size="small" variant="text" color="error" @click="removeServer(server.id)" />
              </template>
            </v-list-item>
          </v-list>

          <v-divider class="mb-4" />
          <div class="text-subtitle-2 mb-2">Add Remote Instance</div>
          <v-text-field v-model="newLabel" label="Label (e.g. Seedbox)" density="compact" variant="outlined" class="mb-2" />
          <v-text-field v-model="newUrl" label="API Base URL (e.g. https://qbit.example.com/api/v2)" density="compact" variant="outlined" class="mb-2" />
          <v-text-field v-model="newApiKey" label="API Key (optional, qBittorrent 5.2+)" density="compact" variant="outlined" type="password" />
          <v-alert type="info" variant="tonal" density="compact" class="mt-2">
            Cross-origin servers require CORS headers or a same-origin reverse proxy (and widening CSP <code>connect-src</code> if using the Docker image).
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="manageDialogOpen = false">Close</v-btn>
          <v-btn color="accent" variant="tonal" prepend-icon="mdi-plus" @click="addServer">Add Server</v-btn>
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

.daemon-menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  min-width: 200px;
  background: rgba(8, 12, 26, 0.97);
  border: 1px solid rgba(0, 212, 255, 0.22);
  border-radius: 14px;
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(0, 212, 255, 0.06);
  backdrop-filter: blur(20px);
  overflow: hidden;
  z-index: 9999;
  animation: menuFadeIn 0.15s ease;
}

.daemon-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  font-size: 0.85rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.7);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: rgba(0, 212, 255, 0.08);
    color: #fff;
  }

  &--active {
    color: #00d4ff;
    font-weight: 600;
  }
}

.daemon-menu__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.25);
  flex-shrink: 0;

  &--active {
    background: #00d4ff;
    box-shadow: 0 0 8px #00d4ff;
  }
}

@keyframes menuFadeIn {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
