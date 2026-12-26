<script setup lang="ts">
import debounce from 'lodash.debounce'
import { computed } from 'vue'
import { useI18nUtils } from '@/composables'
import { useTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const torrentStore = useTorrentStore()

function resetInput() {
  torrentStore.textFilter = ''
}

function openCommandPalette() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
}

const torrentTitleFilter = computed({
  get: () => torrentStore.textFilter,
  set: debounce((newValue: string | null) => {
    torrentStore.textFilter = newValue ?? ''
  }, 300),
})
</script>

<template>
  <v-text-field
    id="searchInput"
    v-model="torrentTitleFilter"
    :label="t('common.search')"
    clearable
    density="compact"
    single-line
    hide-details
    prepend-inner-icon="mdi-magnify"
    variant="solo"
    base-color="white"
    @click:clear="resetInput()">
    <template #append-inner>
      <v-chip size="x-small" variant="tonal" class="d-none d-sm-inline-flex cursor-pointer opacity-70" @click.stop="openCommandPalette"> Ctrl+K </v-chip>
    </template>
  </v-text-field>
</template>
