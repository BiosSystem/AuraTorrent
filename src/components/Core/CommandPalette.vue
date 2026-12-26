<template>
  <v-dialog v-model="isOpen" max-width="640" :scrim="true" transition="dialog-fade-transition">
    <v-card rounded="xl" elevation="24" class="command-palette-card">
      <v-autocomplete
        v-model="selected"
        :items="allItems"
        item-title="title"
        item-value="id"
        return-object
        autofocus
        clearable
        hide-details
        no-data-text="No matching commands or torrents"
        placeholder="Search commands, actions, settings, or torrents..."
        prepend-inner-icon="mdi-magnify"
        variant="solo"
        flat
        class="command-palette-input"
        @update:model-value="onSelect">
        <template #item="{ props, item }">
          <v-list-item v-bind="props" :prepend-icon="item.icon" :title="item.title" :subtitle="item.subtitle">
            <template #append>
              <v-chip size="x-small" variant="tonal" :color="item.chipColor">{{ item.category }}</v-chip>
            </template>
          </v-list-item>
        </template>
      </v-autocomplete>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import AddTorrentDialog from '@/components/Dialogs/AddTorrentDialog.vue'
import BandwidthSchedulerDialog from '@/components/Dialogs/BandwidthSchedulerDialog.vue'
import ThemeLabDialog from '@/components/Dialogs/ThemeLabDialog.vue'
import { formatPercent } from '@/helpers'
import qbit from '@/services/qbit'
import { useAppStore, useDialogStore, useTorrentStore } from '@/stores'

interface PaletteItem {
  id: string
  title: string
  subtitle?: string
  icon: string
  category: 'Navigate' | 'Action' | 'Torrent'
  chipColor: string
  action: () => void | Promise<void>
}

const isOpen = ref(false)
const selected = ref<PaletteItem | null>(null)
const router = useRouter()
const appStore = useAppStore()
const dialogStore = useDialogStore()
const torrentStore = useTorrentStore()
const { torrents } = storeToRefs(torrentStore)

const staticCommands: PaletteItem[] = [
  { id: 'nav-home', title: 'Go to Dashboard', icon: 'mdi-view-dashboard', category: 'Navigate', chipColor: 'info', action: () => void router.push({ name: 'dashboard' }) },
  { id: 'nav-settings', title: 'Open Settings', icon: 'mdi-cog', category: 'Navigate', chipColor: 'info', action: () => void router.push({ name: 'settings' }) },
  {
    id: 'nav-settings-speed',
    title: 'Settings: Speed Limits',
    icon: 'mdi-speedometer',
    category: 'Navigate',
    chipColor: 'info',
    action: () => void router.push({ name: 'settings', params: { tab: 'speed' } }),
  },
  {
    id: 'nav-settings-connection',
    title: 'Settings: Connection',
    icon: 'mdi-network',
    category: 'Navigate',
    chipColor: 'info',
    action: () => void router.push({ name: 'settings', params: { tab: 'connection' } }),
  },
  {
    id: 'nav-settings-downloads',
    title: 'Settings: Downloads',
    icon: 'mdi-download',
    category: 'Navigate',
    chipColor: 'info',
    action: () => void router.push({ name: 'settings', params: { tab: 'downloads' } }),
  },
  { id: 'nav-rss', title: 'Open RSS Feeds', icon: 'mdi-rss', category: 'Navigate', chipColor: 'info', action: () => void router.push({ name: 'rssArticles' }) },
  { id: 'nav-search', title: 'Torrent Search Engine', icon: 'mdi-search-web', category: 'Navigate', chipColor: 'info', action: () => void router.push({ name: 'searchEngine' }) },
  { id: 'nav-logs', title: 'System Logs', icon: 'mdi-file-document-multiple', category: 'Navigate', chipColor: 'info', action: () => void router.push({ name: 'logs' }) },
  { id: 'act-add', title: 'Add Torrent / Magnet', icon: 'mdi-plus-circle', category: 'Action', chipColor: 'accent', action: () => void dialogStore.createDialog(AddTorrentDialog) },
  {
    id: 'act-alt-speed',
    title: 'Toggle Alternative Speed Limits',
    icon: 'mdi-speedometer-slow',
    category: 'Action',
    chipColor: 'accent',
    action: async () => {
      await appStore.toggleAlternativeMode()
      toast.info('Toggled alternative speed limits')
    },
  },
  {
    id: 'act-pause-all',
    title: 'Pause All Torrents',
    icon: 'mdi-pause-circle',
    category: 'Action',
    chipColor: 'warning',
    action: async () => {
      await qbit.pauseTorrents(['all'])
      toast.info('Paused all torrents')
    },
  },
  {
    id: 'act-resume-all',
    title: 'Resume All Torrents',
    icon: 'mdi-play-circle',
    category: 'Action',
    chipColor: 'success',
    action: async () => {
      await qbit.resumeTorrents(['all'])
      toast.success('Resumed all torrents')
    },
  },
  {
    id: 'act-scheduler',
    title: 'Open Bandwidth Scheduler Matrix',
    icon: 'mdi-calendar-clock',
    category: 'Action',
    chipColor: 'accent',
    action: () => void dialogStore.createDialog(BandwidthSchedulerDialog),
  },
  {
    id: 'act-themelab',
    title: 'Open AuraTheme Engine Lab',
    icon: 'mdi-palette-advanced',
    category: 'Action',
    chipColor: 'primary',
    action: () => void dialogStore.createDialog(ThemeLabDialog),
  },
]

const allItems = computed<PaletteItem[]>(() => {
  const torrentItems: PaletteItem[] = torrents.value.slice(0, 200).map(torrent => ({
    id: `torrent-${torrent.hash}`,
    title: torrent.name,
    subtitle: `${torrent.state} · ${formatPercent(torrent.progress)}${torrent.category ? ` · ${torrent.category}` : ''}`,
    icon: 'mdi-file-download-outline',
    category: 'Torrent',
    chipColor: 'secondary',
    action: () => void router.push({ name: 'torrentDetail', params: { hash: torrent.hash } }),
  }))
  return [...staticCommands, ...torrentItems]
})

function onSelect(item: PaletteItem | null) {
  if (item?.action) {
    void item.action()
  }
  selected.value = null
  isOpen.value = false
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    isOpen.value = !isOpen.value
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.command-palette-card {
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.command-palette-input :deep(.v-field__input) {
  font-size: 1.1rem;
  padding-top: 14px;
  padding-bottom: 14px;
}
</style>
