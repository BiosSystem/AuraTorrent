<script setup lang="ts">
import IntervalTree from '@flatten-js/interval-tree'
import { useIntervalFn } from '@vueuse/core'
import { storeToRefs } from 'pinia'
import { onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useTheme } from 'vuetify'
import { FilePriority, PieceState } from '@/constants/qbit'
import { TorrentState } from '@/constants/vuetorrent'
import { getTorrentStateColor } from '@/helpers'
import { useContentStore, useVueTorrentStore } from '@/stores'
import { Torrent } from '@/types/vuetorrent'

const props = defineProps<{ torrent: Torrent; isActive: boolean }>()

const theme = useTheme()
const contentStore = useContentStore()
const { cachedFiles } = storeToRefs(contentStore)
const { fileContentInterval } = storeToRefs(useVueTorrentStore())

const canvas = ref<HTMLCanvasElement>()
const renderCanvasRunning = ref(false)
const cachedPieces = ref<PieceState[]>([])
const isPieceCanvasOverviewOpened = ref(false)

function getThemeColor(colorName: string) {
  const colorValue = theme.current.value.colors[colorName]
  return typeof colorValue === 'string' ? colorValue : colorName
}

async function renderCanvas() {
  if (renderCanvasRunning.value || !canvas.value) return
  const ctx = canvas.value.getContext('2d')
  if (!ctx) return

  renderCanvasRunning.value = true
  try {
    cachedPieces.value = await contentStore.fetchPieceState(props.torrent.hash)
    const width = canvas.value.width
    const height = canvas.value.height
    ctx.clearRect(0, 0, width, height)

    const total = cachedPieces.value.length
    if (total === 0) return

    const selectedRanges = new IntervalTree()
    cachedFiles.value.filter(file => file.priority !== FilePriority.DO_NOT_DOWNLOAD).forEach(file => selectedRanges.insert(file.piece_range, file.name))

    const downloadingColor = getThemeColor('torrent-downloading')
    const downloadedColor = getThemeColor('torrent-ul_stopped')
    const missingColor = getThemeColor('torrent-dl_stopped')

    let color = ''
    let rectWidth = 1

    for (let i = 0; i < total; ++i) {
      const state = cachedPieces.value[i]
      let newColor = ''

      if (state === PieceState.DOWNLOADING) newColor = downloadingColor
      else if (state === PieceState.DOWNLOADED) newColor = downloadedColor
      else if (state === PieceState.MISSING && selectedRanges.intersect_any([i, i])) newColor = missingColor

      if (newColor === color) {
        ++rectWidth
        continue
      }

      if (color !== '') {
        ctx.fillStyle = color
        ctx.fillRect(((i - rectWidth) / total) * width, 0, (rectWidth / total) * width, height)
      }

      rectWidth = 1
      color = newColor
    }

    if (color !== '') {
      ctx.fillStyle = color
      ctx.fillRect(((total - rectWidth) / total) * width, 0, (rectWidth / total) * width, height)
    }
  } finally {
    renderCanvasRunning.value = false
  }
}

function getPieceStateColor(piece: PieceState) {
  switch (piece) {
    case PieceState.MISSING:
      return getTorrentStateColor(TorrentState.DL_STOPPED)
    case PieceState.DOWNLOADING:
      return getTorrentStateColor(TorrentState.DOWNLOADING)
    case PieceState.DOWNLOADED:
      return getTorrentStateColor(TorrentState.UL_STALLED)
  }
}

function renderWrapper() {
  renderCanvas().catch(() => {})
}

const { pause, resume } = useIntervalFn(renderWrapper, fileContentInterval, {
  immediate: false,
  immediateCallback: true,
})

watch(
  () => props.isActive,
  isActive => {
    if (isActive) resume()
    else pause()
  }
)

onMounted(() => {
  if (props.isActive) resume()
})

onBeforeRouteLeave(() => !isPieceCanvasOverviewOpened.value)
</script>

<template>
  <v-dialog v-model="isPieceCanvasOverviewOpened">
    <template #activator="{ props: dialogProps }">
      <canvas v-bind="dialogProps" ref="canvas" class="cursor-pointer" width="2048" height="20" />
    </template>

    <v-card>
      <v-card-title class="ios-margin">
        <v-toolbar color="transparent">
          <v-toolbar-title>{{ $t('torrentDetail.overview.piece_canvas_dialog.title') }}</v-toolbar-title>
          <v-btn icon="mdi-close" @click="isPieceCanvasOverviewOpened = false" />
        </v-toolbar>
      </v-card-title>
      <v-card-text>
        <div class="d-flex flex-row flex-wrap ga-1">
          <div v-for="(piece, i) in cachedPieces" :key="i" :class="['piece-single', `bg-${getPieceStateColor(piece)}`]" />
        </div>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
canvas {
  height: 100%;
  width: 100%;
  border-radius: 4px;
}

.piece-single {
  height: 12px;
  width: 12px;
}
</style>
