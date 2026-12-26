<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { toast } from 'vue3-toastify'
import AddTorrentDialog from '@/components/Dialogs/AddTorrentDialog.vue'
import { useAppStore, useDashboardStore, useDialogStore, useMaindataStore, useNavbarStore } from '@/stores'

const appStore = useAppStore()
const dashboardStore = useDashboardStore()
const dialogStore = useDialogStore()
const navbarStore = useNavbarStore()
const { serverState } = storeToRefs(useMaindataStore())
const { uiMode } = storeToRefs(dashboardStore)

function openAdd() {
  dialogStore.createDialog(AddTorrentDialog)
}

function toggleMode() {
  dashboardStore.setUiMode(uiMode.value === 'easy' ? 'advanced' : 'easy')
}

function openPalette() {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
}

async function toggleAltSpeed() {
  await appStore.toggleAlternativeMode()
  toast.info('Toggled alternative speed limits')
}

function toggleFilters() {
  navbarStore.isDrawerOpen = !navbarStore.isDrawerOpen
}
</script>

<template>
  <nav class="mobile-thumb-bar d-flex d-sm-none" aria-label="Quick actions">
    <button type="button" class="thumb-btn thumb-btn--accent" @click="openAdd">
      <v-icon size="20">mdi-plus-circle</v-icon>
      <span>Add</span>
    </button>
    <button type="button" class="thumb-btn" @click="toggleMode">
      <v-icon size="20">{{ uiMode === 'easy' ? 'mdi-tune-variant' : 'mdi-view-dashboard-outline' }}</v-icon>
      <span>{{ uiMode === 'easy' ? 'Advanced' : 'Easy' }}</span>
    </button>
    <button type="button" class="thumb-btn" @click="openPalette">
      <v-icon size="20">mdi-magnify</v-icon>
      <span>Search</span>
    </button>
    <button type="button" class="thumb-btn" :class="{ 'thumb-btn--warn': serverState?.use_alt_speed_limits }" @click="toggleAltSpeed">
      <v-icon size="20">mdi-speedometer-slow</v-icon>
      <span>Alt</span>
    </button>
    <button type="button" class="thumb-btn" @click="toggleFilters">
      <v-icon size="20">mdi-filter-variant</v-icon>
      <span>Menu</span>
    </button>
  </nav>
</template>

<style scoped lang="scss">
.mobile-thumb-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1005;
  justify-content: space-around;
  align-items: center;
  padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
  background: rgba(11, 15, 24, 0.92);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  border-top: 1px solid rgba(255, 255, 255, 0.09);

  @media (min-width: 600px) {
    display: none !important;
  }
}

.thumb-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 10px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.65rem;
  font-weight: 600;
  cursor: pointer;

  &--accent {
    color: var(--aura-accent, #00ff72);
  }
  &--warn {
    color: #f59e0b;
  }
}
</style>
