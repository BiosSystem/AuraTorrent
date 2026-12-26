<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { useTheme } from 'vuetify'
import { useI18nUtils } from '@/composables'
import { formatSpeed } from '@/helpers'
import dayjs from '@/plugins/dayjs'
import { useMaindataStore, useNavbarStore, useVueTorrentStore } from '@/stores'

const { t } = useI18nUtils()
const theme = useTheme()
const { serverState } = storeToRefs(useMaindataStore())
const navbarStore = useNavbarStore()
const vuetorrentStore = useVueTorrentStore()

const WIDTH = 260
const HEIGHT = 110
const PAD_Y = 8

const hoverIndex = ref<number | null>(null)

const dlColor = computed(() => {
  const c = theme.current.value.colors['download']
  return typeof c === 'string' ? c : '#00d4ff'
})
const ulColor = computed(() => {
  const c = theme.current.value.colors['upload']
  return typeof c === 'string' ? c : '#a78bfa'
})

const dlPoints = computed(() => navbarStore.downloadData)
const ulPoints = computed(() => navbarStore.uploadData)

const dlLimit = computed(() => (vuetorrentStore.displayGraphLimits ? (serverState.value?.dl_rate_limit ?? 0) : 0))
const ulLimit = computed(() => (vuetorrentStore.displayGraphLimits ? (serverState.value?.up_rate_limit ?? 0) : 0))

const maxSpeed = computed(() => {
  let max = 1
  for (const [, v] of dlPoints.value) if (v > max) max = v
  for (const [, v] of ulPoints.value) if (v > max) max = v
  if (dlLimit.value > max) max = dlLimit.value
  if (ulLimit.value > max) max = ulLimit.value
  return max
})

function mapY(val: number): number {
  const usable = HEIGHT - PAD_Y * 2
  return HEIGHT - PAD_Y - (val / maxSpeed.value) * usable
}

function buildLinePath(data: number[][]): string {
  if (data.length === 0) return ''
  const stepX = data.length > 1 ? WIDTH / (data.length - 1) : WIDTH
  return data.map((point, i) => `${i === 0 ? 'M' : 'L'} ${(i * stepX).toFixed(1)} ${mapY(point[1] ?? 0).toFixed(1)}`).join(' ')
}

function buildAreaPath(data: number[][]): string {
  if (data.length === 0) return ''
  const line = buildLinePath(data)
  const stepX = data.length > 1 ? WIDTH / (data.length - 1) : WIDTH
  const lastX = ((data.length - 1) * stepX).toFixed(1)
  return `${line} L ${lastX} ${HEIGHT} L 0 ${HEIGHT} Z`
}

const dlLinePath = computed(() => buildLinePath(dlPoints.value))
const dlAreaPath = computed(() => buildAreaPath(dlPoints.value))
const ulLinePath = computed(() => buildLinePath(ulPoints.value))
const ulAreaPath = computed(() => buildAreaPath(ulPoints.value))

const hoveredSample = computed(() => {
  const idx = hoverIndex.value
  if (idx === null) return null
  const dl = dlPoints.value[idx]
  const ul = ulPoints.value[idx]
  if (!dl && !ul) return null
  const ts = dl?.[0] ?? ul?.[0] ?? Date.now()
  return {
    timeLabel: dayjs(ts).fromNow(),
    dl: formatSpeed(dl?.[1] ?? 0, vuetorrentStore.useBitSpeed),
    ul: formatSpeed(ul?.[1] ?? 0, vuetorrentStore.useBitSpeed),
    x: dlPoints.value.length > 1 ? (idx / (dlPoints.value.length - 1)) * WIDTH : 0,
  }
})

function onMouseMove(event: MouseEvent) {
  const target = event.currentTarget as SVGSVGElement | null
  if (!target || dlPoints.value.length === 0) return
  const rect = target.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  hoverIndex.value = Math.round(ratio * (dlPoints.value.length - 1))
}

function onMouseLeave() {
  hoverIndex.value = null
}
</script>

<template>
  <div class="speed-graph-wrapper">
    <svg class="speed-graph-svg" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" preserveAspectRatio="none" @mousemove="onMouseMove" @mouseleave="onMouseLeave">
      <defs>
        <linearGradient id="aura-dl-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="dlColor" stop-opacity="0.45" />
          <stop offset="100%" :stop-color="dlColor" stop-opacity="0.02" />
        </linearGradient>
        <linearGradient id="aura-ul-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="ulColor" stop-opacity="0.4" />
          <stop offset="100%" :stop-color="ulColor" stop-opacity="0.02" />
        </linearGradient>
      </defs>

      <line v-if="dlLimit > 0" x1="0" :x2="WIDTH" :y1="mapY(dlLimit)" :y2="mapY(dlLimit)" :stroke="dlColor" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.7" />
      <line v-if="ulLimit > 0" x1="0" :x2="WIDTH" :y1="mapY(ulLimit)" :y2="mapY(ulLimit)" :stroke="ulColor" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.7" />

      <path v-if="ulAreaPath" :d="ulAreaPath" fill="url(#aura-ul-grad)" />
      <path v-if="dlAreaPath" :d="dlAreaPath" fill="url(#aura-dl-grad)" />
      <path v-if="ulLinePath" :d="ulLinePath" fill="none" :stroke="ulColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      <path v-if="dlLinePath" :d="dlLinePath" fill="none" :stroke="dlColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />

      <line v-if="hoveredSample" :x1="hoveredSample.x" :x2="hoveredSample.x" y1="0" :y2="HEIGHT" stroke="rgba(255,255,255,0.35)" stroke-width="1" />
    </svg>

    <div v-if="hoveredSample" class="speed-graph-tooltip tabular-nums">
      <div class="tooltip-time">{{ hoveredSample.timeLabel }}</div>
      <div class="tooltip-row">
        <span class="dot" :style="{ background: dlColor }" />
        {{ t('navbar.side.speed_graph.download_label') }}: {{ hoveredSample.dl }}
      </div>
      <div class="tooltip-row">
        <span class="dot" :style="{ background: ulColor }" />
        {{ t('navbar.side.speed_graph.upload_label') }}: {{ hoveredSample.ul }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.speed-graph-wrapper {
  position: relative;
  width: 100%;
  height: 110px;
}

.speed-graph-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.speed-graph-tooltip {
  position: absolute;
  top: 4px;
  left: 6px;
  padding: 4px 8px;
  border-radius: 8px;
  background: rgba(10, 14, 24, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: 0.7rem;
  line-height: 1.35;
  pointer-events: none;
  z-index: 5;
}

.tooltip-time {
  color: rgba(255, 255, 255, 0.6);
  margin-bottom: 2px;
}

.tooltip-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}
</style>
