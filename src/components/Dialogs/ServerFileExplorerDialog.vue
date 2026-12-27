<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { DirectoryContentMode } from '@/constants/qbit'
import qbit from '@/services/qbit'

const props = defineProps<{
  modelValue: boolean
  initialPath?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [boolean]
  select: [string]
}>()

const currentPath = ref(props.initialPath?.trim() || '/')
const entries = ref<string[]>([])
const loading = ref(false)
const errorMsg = ref('')

function getParentPath(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '')
  if (!normalized || normalized === '/') return '/'
  const idx = normalized.lastIndexOf('/')
  if (idx <= 0) return '/'
  return normalized.slice(0, idx)
}

function getBasename(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '')
  const parts = normalized.split('/')
  return parts[parts.length - 1] || path
}

async function browse(targetPath: string) {
  const cleaned = targetPath.trim() || '/'
  loading.value = true
  errorMsg.value = ''
  try {
    const result = await qbit.getDirectoryContent(cleaned, DirectoryContentMode.ONLY_DIRECTORIES)
    if (result === null) {
      errorMsg.value = `Cannot open directory "${cleaned}" (check path or permissions).`
      entries.value = []
    } else {
      currentPath.value = cleaned
      entries.value = [...result].sort((a, b) => a.localeCompare(b))
    }
  } catch {
    errorMsg.value = 'Server directory browsing requires qBittorrent 5.0+.'
    entries.value = []
  } finally {
    loading.value = false
  }
}

function goUp() {
  void browse(getParentPath(currentPath.value))
}

function selectCurrent() {
  emit('select', currentPath.value)
  emit('update:modelValue', false)
}

onMounted(() => {
  void browse(currentPath.value)
})
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="620" @update:model-value="emit('update:modelValue', $event)">
    <v-card>
      <v-card-title class="d-flex align-center">
        <v-icon icon="mdi-folder-search-outline" class="mr-2" color="accent" />
        Server File Explorer
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="emit('update:modelValue', false)" />
      </v-card-title>

      <v-card-text>
        <div class="d-flex align-center ga-2 mb-3">
          <v-btn icon="mdi-arrow-up" size="small" variant="tonal" title="Parent directory" @click="goUp" />
          <v-text-field v-model="currentPath" density="compact" hide-details variant="outlined" label="Directory path" @keydown.enter.prevent="browse(currentPath)" />
          <v-btn size="small" color="primary" variant="tonal" :loading="loading" @click="browse(currentPath)">Go</v-btn>
        </div>

        <v-alert v-if="errorMsg" type="warning" variant="tonal" density="compact" class="mb-3">
          {{ errorMsg }}
        </v-alert>

        <v-progress-linear v-if="loading" indeterminate color="accent" class="mb-2" />

        <v-list v-if="entries.length > 0" density="compact" max-height="320" class="overflow-y-auto explorer-list">
          <v-list-item v-for="dir in entries" :key="dir" prepend-icon="mdi-folder" :title="getBasename(dir)" :subtitle="dir" rounded="lg" @click="browse(dir)" />
        </v-list>
        <div v-else-if="!loading && !errorMsg" class="text-caption text-muted pa-4 text-center">No subdirectories found in this folder.</div>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">Cancel</v-btn>
        <v-btn color="accent" variant="tonal" prepend-icon="mdi-check" @click="selectCurrent">Select This Folder</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.explorer-list {
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
}
</style>
