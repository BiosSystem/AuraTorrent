<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { toast } from 'vue3-toastify'
import { applyAuraTheme, DEFAULT_AURA_THEME, loadAuraTheme, parseAuraThemeJson, resetAuraTheme, saveAuraTheme } from '@/helpers/auraTheme'
import { useDialogStore } from '@/stores'

const props = defineProps<{
  guid: string
}>()

const dialogStore = useDialogStore()

const accentColor = ref(DEFAULT_AURA_THEME.accent)
const blurRadius = ref(DEFAULT_AURA_THEME.blur)
const glowIntensity = ref(DEFAULT_AURA_THEME.glow)
const fileInput = ref<HTMLInputElement | null>(null)

onMounted(() => {
  const current = loadAuraTheme()
  accentColor.value = current.accent
  blurRadius.value = current.blur
  glowIntensity.value = current.glow
})

function applyTheme() {
  applyAuraTheme({
    accent: accentColor.value,
    blur: blurRadius.value,
    glow: glowIntensity.value,
  })
}

function saveTheme() {
  saveAuraTheme({
    accent: accentColor.value,
    blur: blurRadius.value,
    glow: glowIntensity.value,
  })
  toast.success('Theme applied and saved!')
  dialogStore.deleteDialog(props.guid)
}

function handleReset() {
  const defaults = resetAuraTheme()
  accentColor.value = defaults.accent
  blurRadius.value = defaults.blur
  glowIntensity.value = defaults.glow
  toast.info('Theme reset to default.')
}

function cancelTheme() {
  applyAuraTheme(loadAuraTheme())
  dialogStore.deleteDialog(props.guid)
}

function exportTheme() {
  const themeConfig = {
    accent: accentColor.value,
    blur: blurRadius.value,
    glow: glowIntensity.value,
  }
  const blob = new Blob([JSON.stringify(themeConfig, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'aura-theme.json'
  a.click()
  URL.revokeObjectURL(url)
  toast.info('Theme exported as JSON.')
}

function triggerImport() {
  fileInput.value?.click()
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const parsed = parseAuraThemeJson(text)
    if (!parsed) {
      toast.error('Invalid AuraTheme JSON file.')
      return
    }
    accentColor.value = parsed.accent
    blurRadius.value = parsed.blur
    glowIntensity.value = parsed.glow
    applyTheme()
    toast.success('Theme imported! Click Save Theme to persist.')
  } catch {
    toast.error('Failed to read theme file.')
  } finally {
    input.value = ''
  }
}
</script>

<template>
  <v-dialog :model-value="true" max-width="520" @update:model-value="cancelTheme">
    <v-card class="theme-lab-dialog">
      <v-card-title class="d-flex align-center text-primary">
        <v-icon icon="mdi-palette-advanced" class="mr-2" />
        AuraTheme Engine Lab
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="cancelTheme" />
      </v-card-title>

      <v-card-text>
        <input ref="fileInput" type="file" accept=".json,application/json" class="d-none" @change="handleImportFile" />

        <v-color-picker v-model="accentColor" hide-canvas hide-inputs show-swatches class="mb-4" @update:model-value="applyTheme" />

        <div class="text-caption mb-1">Glassmorphism Blur Radius</div>
        <v-slider v-model="blurRadius" min="0" max="40" step="1" thumb-label @update:model-value="applyTheme">
          <template #append>
            <span class="text-caption">{{ blurRadius }}px</span>
          </template>
        </v-slider>

        <div class="text-caption mb-1">Neon Glow Intensity</div>
        <v-slider v-model="glowIntensity" min="0" max="100" step="1" thumb-label @update:model-value="applyTheme">
          <template #append>
            <span class="text-caption">{{ glowIntensity }}%</span>
          </template>
        </v-slider>

        <v-alert type="info" variant="tonal" class="mt-4" density="compact"> AuraTheme changes preview in real-time and persist across reloads once saved. </v-alert>
      </v-card-text>

      <v-card-actions class="flex-wrap ga-1">
        <v-btn variant="text" prepend-icon="mdi-import" @click="triggerImport">Import</v-btn>
        <v-btn variant="text" prepend-icon="mdi-export" @click="exportTheme">Export</v-btn>
        <v-btn variant="text" prepend-icon="mdi-restore" @click="handleReset">Reset</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="cancelTheme">Cancel</v-btn>
        <v-btn color="primary" variant="tonal" @click="saveTheme">Save Theme</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.theme-lab-dialog {
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(var(--aura-blur, 16px));
}
</style>
