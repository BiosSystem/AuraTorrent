<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useAppStore, useDashboardStore } from '@/stores'

defineEmits(['resumeTorrents', 'pauseTorrents', 'deleteTorrents', 'openSearchEngine', 'openRssArticles', 'openTorrentCreator', 'openCookiesManager', 'openLogs', 'openSettings'])

const appStore = useAppStore()
const { selectedTorrents } = storeToRefs(useDashboardStore())
</script>

<template>
  <div class="torrent-control-pill d-inline-flex align-center mr-1">
    <v-chip v-if="selectedTorrents.length > 0" size="x-small" color="accent" variant="tonal" class="ml-2 mr-1 tabular-nums">
      {{ selectedTorrents.length }}
    </v-chip>

    <v-tooltip :text="$t('topbar.actions.resume')" location="bottom">
      <template #activator="{ props }">
        <v-btn icon="mdi-play" density="comfortable" class="action-resume" v-bind="props" @click="$emit('resumeTorrents')" />
      </template>
    </v-tooltip>

    <v-tooltip :text="$t('topbar.actions.pause')" location="bottom">
      <template #activator="{ props }">
        <v-btn icon="mdi-pause" density="comfortable" class="action-pause" v-bind="props" @click="$emit('pauseTorrents')" />
      </template>
    </v-tooltip>

    <v-tooltip :text="$t('topbar.actions.delete')" location="bottom">
      <template #activator="{ props }">
        <v-btn icon="mdi-delete" density="comfortable" class="action-delete" v-bind="props" @click="$emit('deleteTorrents')" />
      </template>
    </v-tooltip>
  </div>

  <v-divider vertical inset class="mx-1" />

  <v-tooltip :text="$t('topbar.actions.searchEngine')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-search-web" v-bind="props" @click="$emit('openSearchEngine')" />
    </template>
  </v-tooltip>

  <v-tooltip :text="$t('topbar.actions.rssArticles')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-rss" v-bind="props" @click="$emit('openRssArticles')" />
    </template>
  </v-tooltip>

  <v-tooltip v-if="appStore.isFeatureAvailable('5')" :text="$t('topbar.actions.torrentCreator')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-file-plus" v-bind="props" @click="$emit('openTorrentCreator')" />
    </template>
  </v-tooltip>

  <v-tooltip v-if="appStore.isFeatureAvailable('5.1')" :text="$t('topbar.actions.cookies')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-cookie" v-bind="props" @click="$emit('openCookiesManager')" />
    </template>
  </v-tooltip>

  <v-tooltip :text="$t('topbar.actions.logs')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-file-document-multiple" v-bind="props" @click="$emit('openLogs')" />
    </template>
  </v-tooltip>

  <v-tooltip :text="$t('topbar.actions.settings')" location="bottom">
    <template #activator="{ props }">
      <v-btn icon="mdi-cog" v-bind="props" @click="$emit('openSettings')" />
    </template>
  </v-tooltip>
</template>

<style scoped>
.torrent-control-pill {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 2px;
}

.action-resume:hover {
  color: #10b981 !important;
  background: rgba(16, 185, 129, 0.14) !important;
}

.action-pause:hover {
  color: #f59e0b !important;
  background: rgba(245, 158, 11, 0.14) !important;
}

.action-delete:hover {
  color: #f43f5e !important;
  background: rgba(244, 63, 94, 0.14) !important;
}
</style>
