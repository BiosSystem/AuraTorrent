<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { toast } from 'vue3-toastify'
import { createEmptyScheduleMatrix, loadBandwidthSchedule, saveBandwidthSchedule, type ScheduleMode } from '@/helpers/bandwidthScheduler'
import { useDialogStore } from '@/stores'

const props = defineProps<{
  guid: string
}>()

const dialogStore = useDialogStore()
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 24 }, (_, i) => i)

const schedule = ref<ScheduleMode[][]>(createEmptyScheduleMatrix())
const enabled = ref(false)

const now = new Date()
const currentDayIdx = (now.getDay() + 6) % 7
const currentHourIdx = now.getHours()

const isDragging = ref(false)
const dragValue = ref<ScheduleMode>(0)

onMounted(() => {
  const loaded = loadBandwidthSchedule()
  schedule.value = loaded.matrix
  enabled.value = loaded.enabled
})

function saveSchedule() {
  saveBandwidthSchedule(schedule.value, enabled.value)
  window.dispatchEvent(new CustomEvent('auratorrent:schedule-updated'))
  toast.success(enabled.value ? 'Bandwidth schedule saved and enabled!' : 'Bandwidth schedule saved (paused).')
  dialogStore.deleteDialog(props.guid)
}

function clearSchedule() {
  schedule.value = createEmptyScheduleMatrix()
}

function handleMousedown(dayIdx: number, hourIdx: number) {
  isDragging.value = true
  dragValue.value = ((schedule.value[dayIdx][hourIdx] + 1) % 3) as ScheduleMode
  schedule.value[dayIdx][hourIdx] = dragValue.value
}

function handleMouseenter(dayIdx: number, hourIdx: number) {
  if (isDragging.value) {
    schedule.value[dayIdx][hourIdx] = dragValue.value
  }
}

function handleMouseup() {
  isDragging.value = false
}
</script>

<template>
  <v-dialog :model-value="true" max-width="820" @update:model-value="dialogStore.deleteDialog(props.guid)">
    <v-card class="schedule-dialog" @mouseup="handleMouseup" @mouseleave="handleMouseup">
      <v-card-title class="d-flex align-center">
        <v-icon icon="mdi-calendar-clock" class="mr-2" color="accent" />
        Bandwidth Scheduling Matrix
        <v-spacer />
        <v-switch v-model="enabled" color="accent" density="compact" hide-details label="Active" class="mr-2" />
        <v-btn icon="mdi-close" variant="text" @click="dialogStore.deleteDialog(props.guid)" />
      </v-card-title>

      <v-card-text>
        <div class="schedule-legend d-flex flex-wrap mb-4 ga-4">
          <div class="legend-item">
            <div class="legend-box val-0" />
            Normal (Default Limits)
          </div>
          <div class="legend-item">
            <div class="legend-box val-1" />
            Slow (Alt Speed Mode)
          </div>
          <div class="legend-item">
            <div class="legend-box val-2" />
            Stop (Pause All Torrents)
          </div>
        </div>

        <div class="schedule-grid" @dragstart.prevent>
          <div class="grid-header-row">
            <div class="grid-cell empty" />
            <div v-for="h in HOURS" :key="`h-${h}`" class="grid-cell hour-label">{{ h }}</div>
          </div>

          <div v-for="(day, dIdx) in DAYS" :key="`d-${dIdx}`" class="grid-row">
            <div class="grid-cell day-label">{{ day }}</div>
            <div
              v-for="h in HOURS"
              :key="`c-${dIdx}-${h}`"
              class="grid-cell schedule-cell"
              :class="[`val-${schedule[dIdx][h]}`, { 'is-now': dIdx === currentDayIdx && h === currentHourIdx }]"
              @mousedown="handleMousedown(dIdx, h)"
              @mouseenter="handleMouseenter(dIdx, h)" />
          </div>
        </div>

        <div class="mt-4 text-caption text-grey">
          Click and drag to paint the schedule. When active, AuraTorrent evaluates the current hour every minute and toggles Alternative Speed Limits or pauses traffic
          automatically while open.
        </div>
      </v-card-text>

      <v-card-actions>
        <v-btn variant="text" prepend-icon="mdi-eraser" @click="clearSchedule">Clear All</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="dialogStore.deleteDialog(props.guid)">Cancel</v-btn>
        <v-btn color="accent" variant="tonal" @click="saveSchedule">Save Schedule</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.schedule-legend {
  font-size: 0.85rem;
}
.legend-item {
  display: flex;
  align-items: center;
}
.legend-box {
  width: 16px;
  height: 16px;
  margin-right: 8px;
  border-radius: 4px;
}

.schedule-grid {
  display: flex;
  flex-direction: column;
  gap: 2px;
  user-select: none;
  overflow-x: auto;
}
.grid-header-row,
.grid-row {
  display: flex;
  gap: 2px;
}
.grid-cell {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.7rem;
  flex-shrink: 0;
}
.empty {
  width: 40px;
}
.day-label {
  width: 40px;
  justify-content: flex-start;
  font-weight: bold;
}
.hour-label {
  color: rgba(255, 255, 255, 0.5);
}

.schedule-cell {
  background: rgba(128, 128, 128, 0.2);
  border-radius: 2px;
  cursor: crosshair;
  transition: transform 0.1s;
}
.schedule-cell:hover {
  transform: scale(1.1);
  z-index: 1;
}
.schedule-cell.is-now {
  outline: 2px solid #ffffff;
  outline-offset: -1px;
}

.val-0 {
  background: rgba(0, 255, 102, 0.6);
}
.val-1 {
  background: rgba(255, 193, 7, 0.6);
}
.val-2 {
  background: rgba(244, 67, 54, 0.6);
}

.schedule-dialog {
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(var(--aura-blur, 16px));
}
</style>
