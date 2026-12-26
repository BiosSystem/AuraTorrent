<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue3-toastify'
import AddTorrentDialog from '@/components/Dialogs/AddTorrentDialog.vue'
import SpeedGraph from '@/components/Navbar/SideWidgets/SpeedGraph.vue'
import { ConnectionStatus } from '@/constants/qbit'
import { TorrentState } from '@/constants/vuetorrent'
import { formatData, formatDuration, formatPercent, formatSpeed } from '@/helpers'
import { buildSmartSummary } from '@/helpers/smartSummary'
import dayjs from '@/plugins/dayjs'
import qbit from '@/services/qbit'
import { useAppStore, useDashboardStore, useDialogStore, useMaindataStore, useTorrentStore, useVueTorrentStore } from '@/stores'
import type { Torrent } from '@/types/vuetorrent'

const router = useRouter()
const appStore = useAppStore()
const dashboardStore = useDashboardStore()
const dialogStore = useDialogStore()
const maindataStore = useMaindataStore()
const torrentStore = useTorrentStore()
const vuetorrentStore = useVueTorrentStore()

const { serverState } = storeToRefs(maindataStore)
const { torrents, statusFilter } = storeToRefs(torrentStore)
const { useBitSpeed, useBinarySize } = storeToRefs(vuetorrentStore)

const summary = computed(() =>
  buildSmartSummary(torrents.value, serverState.value, {
    useBitSpeed: useBitSpeed.value,
    useBinarySize: useBinarySize.value,
  })
)

const connectionBadge = computed(() => {
  switch (serverState.value?.connection_status) {
    case ConnectionStatus.CONNECTED:
      return { label: 'Connected', color: 'success', icon: 'mdi-check-circle' }
    case ConnectionStatus.FIREWALLED:
      return { label: 'Firewalled', color: 'warning', icon: 'mdi-shield-alert' }
    case ConnectionStatus.DISCONNECTED:
      return { label: 'Disconnected', color: 'error', icon: 'mdi-wifi-off' }
    default:
      return { label: 'Unknown', color: 'grey', icon: 'mdi-help-circle' }
  }
})

const soonestPercent = computed(() => Math.round((summary.value.finishingSoonest?.progress ?? 0) * 100))

function openTorrent(torrent: Torrent) {
  void router.push({ name: 'torrentDetail', params: { hash: torrent.hash } })
}

function drillDownToAdvanced(states: TorrentState[] = []) {
  statusFilter.value = [...states]
  dashboardStore.setUiMode('advanced')
}

function openAddTorrent() {
  dialogStore.createDialog(AddTorrentDialog)
}

async function toggleAltSpeed() {
  await appStore.toggleAlternativeMode()
  toast.info('Toggled alternative speed limits')
}

async function pauseOrResumeAll() {
  if (summary.value.counts.downloading > 0) {
    await qbit.pauseTorrents(['all'])
    toast.info('Paused all torrents')
  } else {
    await qbit.resumeTorrents(['all'])
    toast.success('Resumed all torrents')
  }
}

async function pauseSingle(torrent: Torrent) {
  await qbit.pauseTorrents([torrent.hash])
  toast.info(`Paused ${torrent.name}`)
}

function formatCompletedAgo(ts: number): string {
  return ts > 0 ? dayjs.unix(ts).fromNow() : 'Recently'
}
</script>

<template>
  <div class="easy-dashboard">
    <div class="bento-grid">
      <!-- 1. Smart Pulse Hero -->
      <section class="bento-card span-2 hero-card" data-container>
        <div class="bento-header">
          <div class="d-flex align-center ga-2">
            <span class="pulse-dot" :class="summary.isHealthy ? 'pulse-dot--ok' : 'pulse-dot--warn'" />
            <span class="bento-eyebrow">SMART PULSE</span>
          </div>
          <v-chip size="x-small" :color="summary.isHealthy ? 'success' : 'warning'" variant="tonal">
            {{ summary.isHealthy ? 'Healthy' : `${summary.anomalies.length} Alert${summary.anomalies.length === 1 ? '' : 's'}` }}
          </v-chip>
        </div>

        <h2 class="hero-headline tabular-nums">{{ summary.pulseHeadline }}</h2>
        <p class="hero-subline tabular-nums">{{ summary.pulseSubline }}</p>

        <div class="kpi-strip tabular-nums">
          <button type="button" class="kpi-pill" @click="drillDownToAdvanced([])">
            <span class="kpi-pill__val">{{ summary.counts.total }}</span>
            <span class="kpi-pill__lbl">Total</span>
          </button>
          <button type="button" class="kpi-pill kpi-pill--dl" @click="drillDownToAdvanced([TorrentState.DOWNLOADING, TorrentState.DL_FORCED, TorrentState.META_DOWNLOAD])">
            <span class="kpi-pill__val">{{ summary.counts.downloading }}</span>
            <span class="kpi-pill__lbl">Downloading</span>
          </button>
          <button type="button" class="kpi-pill kpi-pill--ul" @click="drillDownToAdvanced([TorrentState.UPLOADING, TorrentState.UL_FORCED, TorrentState.UL_STALLED])">
            <span class="kpi-pill__val">{{ summary.counts.seeding }}</span>
            <span class="kpi-pill__lbl">Seeding</span>
          </button>
          <button type="button" class="kpi-pill" @click="drillDownToAdvanced([])">
            <span class="kpi-pill__val">{{ summary.counts.completed }}</span>
            <span class="kpi-pill__lbl">Done</span>
          </button>
        </div>

        <div class="hero-actions">
          <v-btn color="accent" variant="tonal" size="small" prepend-icon="mdi-plus" @click="openAddTorrent">Add Torrent</v-btn>
          <v-btn :color="serverState?.use_alt_speed_limits ? 'warning' : undefined" variant="tonal" size="small" prepend-icon="mdi-speedometer-slow" @click="toggleAltSpeed">
            {{ serverState?.use_alt_speed_limits ? 'Alt Speed On' : 'Alt Speed' }}
          </v-btn>
          <v-btn variant="tonal" size="small" :prepend-icon="summary.counts.downloading > 0 ? 'mdi-pause' : 'mdi-play'" @click="pauseOrResumeAll">
            {{ summary.counts.downloading > 0 ? 'Pause All' : 'Resume All' }}
          </v-btn>
        </div>
      </section>

      <!-- 2. Live Throughput & Sparkline -->
      <section class="bento-card span-2" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">LIVE THROUGHPUT</span>
          <span class="text-caption text-muted tabular-nums">
            Session: ↓ {{ formatData(serverState?.dl_info_data ?? 0, useBinarySize) }} · ↑ {{ formatData(serverState?.up_info_data ?? 0, useBinarySize) }}
          </span>
        </div>

        <div class="throughput-row tabular-nums">
          <div class="throughput-metric">
            <span class="metric-label metric-label--dl">↓ Download</span>
            <span class="metric-value">{{ formatSpeed(serverState?.dl_info_speed ?? 0, useBitSpeed) }}</span>
          </div>
          <div class="throughput-metric">
            <span class="metric-label metric-label--ul">↑ Upload</span>
            <span class="metric-value">{{ formatSpeed(serverState?.up_info_speed ?? 0, useBitSpeed) }}</span>
          </div>
        </div>

        <div class="mt-2">
          <SpeedGraph />
        </div>
      </section>

      <!-- 3. Top Downloader -->
      <section class="bento-card" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">TOP DOWNLOADER</span>
          <v-icon size="16" color="info">mdi-arrow-down-bold-circle-outline</v-icon>
        </div>

        <template v-if="summary.topDownloader">
          <div class="spotlight-name cursor-pointer" :title="summary.topDownloader.name" @click="openTorrent(summary.topDownloader)">
            {{ summary.topDownloader.name }}
          </div>
          <div class="spotlight-speed text-info tabular-nums">
            {{ formatSpeed(summary.topDownloader.dlspeed, useBitSpeed) }}
          </div>
          <v-progress-linear :model-value="summary.topDownloader.progress * 100" color="info" height="6" rounded class="my-2" />
          <div class="d-flex align-center justify-space-between text-caption text-muted tabular-nums">
            <span>{{ formatPercent(summary.topDownloader.progress) }}</span>
            <v-btn size="x-small" variant="text" icon="mdi-pause" @click.stop="pauseSingle(summary.topDownloader)" />
          </div>
        </template>
        <div v-else class="empty-card-state">No active downloads right now.</div>
      </section>

      <!-- 4. Top Uploader -->
      <section class="bento-card" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">TOP UPLOADER</span>
          <v-icon size="16" color="success">mdi-arrow-up-bold-circle-outline</v-icon>
        </div>

        <template v-if="summary.topUploader">
          <div class="spotlight-name cursor-pointer" :title="summary.topUploader.name" @click="openTorrent(summary.topUploader)">
            {{ summary.topUploader.name }}
          </div>
          <div class="spotlight-speed text-success tabular-nums">
            {{ formatSpeed(summary.topUploader.upspeed, useBitSpeed) }}
          </div>
          <div class="d-flex align-center justify-space-between text-caption text-muted tabular-nums mt-auto pt-3">
            <span>Ratio {{ summary.topUploader.ratio.toFixed(2) }}</span>
            <span>↑ {{ formatData(summary.topUploader.uploaded, useBinarySize) }}</span>
          </div>
        </template>
        <div v-else class="empty-card-state">No active uploads right now.</div>
      </section>

      <!-- 5. Finishing Soonest -->
      <section class="bento-card" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">FINISHING SOONEST</span>
          <v-icon size="16" color="accent">mdi-timer-sand</v-icon>
        </div>

        <template v-if="summary.finishingSoonest">
          <div class="soonest-body cursor-pointer" @click="openTorrent(summary.finishingSoonest)">
            <div class="progress-ring tabular-nums" :style="{ '--ring-pct': `${soonestPercent}%` }">
              <span>{{ soonestPercent }}%</span>
            </div>
            <div class="soonest-info">
              <div class="spotlight-name" :title="summary.finishingSoonest.name">{{ summary.finishingSoonest.name }}</div>
              <div class="text-caption text-accent tabular-nums mt-1">
                ETA {{ formatDuration(summary.finishingSoonest.eta, 'seconds', summary.finishingSoonest.eta >= 3600 ? 'H[h] m[m]' : 'm[m] s[s]') }}
              </div>
            </div>
          </div>
        </template>
        <div v-else class="empty-card-state">No downloads in progress.</div>
      </section>

      <!-- 6. Storage & Health -->
      <section class="bento-card" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">STORAGE & HEALTH</span>
          <v-chip size="x-small" :color="connectionBadge.color" variant="tonal" :prepend-icon="connectionBadge.icon">
            {{ connectionBadge.label }}
          </v-chip>
        </div>

        <div class="spotlight-speed tabular-nums">
          {{ formatData(serverState?.free_space_on_disk ?? 0, useBinarySize) }}
          <span class="text-caption text-muted font-weight-regular">free</span>
        </div>

        <div class="health-meta tabular-nums mt-auto pt-3">
          <div>
            <span class="text-muted">Ratio</span>
            <strong>{{ serverState?.global_ratio ?? '0.00' }}</strong>
          </div>
          <div>
            <span class="text-muted">DHT</span>
            <strong>{{ serverState?.dht_nodes ?? 0 }}</strong>
          </div>
          <div>
            <span class="text-muted">Peers</span>
            <strong>{{ serverState?.total_peer_connections ?? 0 }}</strong>
          </div>
        </div>
      </section>

      <!-- 7. Recently Completed -->
      <section class="bento-card span-2" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">RECENTLY COMPLETED</span>
          <v-btn size="x-small" variant="text" color="primary" @click="drillDownToAdvanced([])">View All →</v-btn>
        </div>

        <div v-if="summary.recentlyCompleted.length > 0" class="recent-list">
          <div v-for="item in summary.recentlyCompleted" :key="item.hash" class="recent-item" @click="openTorrent(item)">
            <v-icon size="16" color="success" class="flex-shrink-0">mdi-check-circle-outline</v-icon>
            <span class="recent-item__name" :title="item.name">{{ item.name }}</span>
            <span class="recent-item__meta tabular-nums">{{ formatData(item.size, useBinarySize) }} · {{ formatCompletedAgo(item.completed_on) }}</span>
          </div>
        </div>
        <div v-else class="empty-card-state">Completed downloads will appear here.</div>
      </section>

      <!-- 8. Needs Attention (Dynamic Anomaly Card) -->
      <section class="bento-card span-2" :class="{ 'bento-card--alert': !summary.isHealthy }" data-container>
        <div class="bento-header">
          <span class="bento-eyebrow">NEEDS ATTENTION</span>
          <v-icon size="16" :color="summary.isHealthy ? 'success' : 'warning'">
            {{ summary.isHealthy ? 'mdi-shield-check-outline' : 'mdi-alert-circle-outline' }}
          </v-icon>
        </div>

        <div v-if="summary.anomalies.length > 0" class="anomaly-list">
          <div
            v-for="item in summary.anomalies"
            :key="item.id"
            class="anomaly-row"
            :class="[`anomaly-row--${item.severity}`, { 'cursor-pointer': Boolean(item.filterStates) }]"
            @click="item.filterStates && drillDownToAdvanced(item.filterStates)">
            <v-icon size="18" :color="item.severity === 'error' ? 'error' : 'warning'">
              {{ item.severity === 'error' ? 'mdi-alert-octagon' : 'mdi-alert' }}
            </v-icon>
            <div class="flex-grow-1">
              <div class="text-body-2 font-weight-semibold">{{ item.title }}</div>
              <div class="text-caption text-muted">{{ item.detail }}</div>
            </div>
            <v-icon v-if="item.filterStates" size="16" class="opacity-60">mdi-chevron-right</v-icon>
          </div>
        </div>
        <div v-else class="healthy-state">
          <v-icon size="28" color="success">mdi-check-decagram-outline</v-icon>
          <div>
            <div class="text-body-2 font-weight-semibold">All systems healthy</div>
            <div class="text-caption text-muted">Zero errored or stalled torrents detected.</div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.easy-dashboard {
  max-width: 1360px;
  margin: 0 auto;
  padding: 12px 8px 80px;
}

.bento-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.span-2 {
  grid-column: span 2;
}

@media (max-width: 1100px) {
  .bento-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .bento-grid {
    grid-template-columns: 1fr;
  }
  .span-2 {
    grid-column: span 1;
  }
}

.bento-card {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  padding: 18px;
  border-radius: 18px;
  color: rgb(var(--v-theme-on-surface));
  background: rgba(var(--v-theme-surface), 0.92);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  box-shadow:
    0 4px 20px rgba(0, 0, 0, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);
  transition: border-color 0.2s ease;

  &:hover {
    border-color: color-mix(in oklch, var(--aura-accent, #00ff72) 32%, rgba(var(--v-theme-on-surface), 0.16));
  }

  &--alert {
    border-color: rgba(245, 158, 11, 0.38);
    background: linear-gradient(180deg, rgba(245, 158, 11, 0.09) 0%, rgba(var(--v-theme-surface), 0.95) 100%);
  }
}

.hero-card {
  background: radial-gradient(circle at 8% 12%, color-mix(in oklch, var(--aura-accent, #00ff72) 15%, transparent), transparent 55%), rgba(var(--v-theme-surface), 0.95);
}

.bento-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.bento-eyebrow {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  opacity: 0.65;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  &--ok {
    background: #10b981;
    box-shadow: 0 0 8px #10b981;
  }
  &--warn {
    background: #f59e0b;
    box-shadow: 0 0 8px #f59e0b;
  }
}

.hero-headline {
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.35;
  margin-bottom: 4px;
}

.hero-subline {
  font-size: 0.85rem;
  opacity: 0.68;
  margin-bottom: 14px;
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 14px;
}

.kpi-pill {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  background: rgba(var(--v-theme-on-surface), 0.04);
  cursor: pointer;
  color: inherit;
  transition: background-color 0.15s ease;

  &:hover {
    background: rgba(var(--v-theme-on-surface), 0.08);
  }
  &__val {
    font-size: 1.15rem;
    font-weight: 700;
  }
  &__lbl {
    font-size: 0.7rem;
    opacity: 0.65;
  }
  &--dl .kpi-pill__val {
    color: #38bdf8;
  }
  &--ul .kpi-pill__val {
    color: #34d399;
  }
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
}

.throughput-row {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
}

.throughput-metric {
  display: flex;
  flex-direction: column;
}

.metric-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  &--dl {
    color: #38bdf8;
  }
  &--ul {
    color: #a78bfa;
  }
}

.metric-value {
  font-size: 1.35rem;
  font-weight: 700;
}

.spotlight-name {
  font-size: 0.92rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-bottom: 6px;
}

.spotlight-speed {
  font-size: 1.3rem;
  font-weight: 700;
}

.soonest-body {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: auto;
}

.soonest-info {
  min-width: 0;
  flex: 1;
}

.progress-ring {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  flex-shrink: 0;
  background: conic-gradient(var(--aura-accent, #00ff72) var(--ring-pct), rgba(255, 255, 255, 0.08) 0);
  display: grid;
  place-items: center;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    inset: 6px;
    border-radius: 50%;
    background: rgb(var(--v-theme-surface));
  }

  span {
    position: relative;
    z-index: 1;
    font-size: 0.72rem;
    font-weight: 700;
  }
}

.health-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  gap: 8px;

  > div {
    display: flex;
    flex-direction: column;
  }
}

.recent-list,
.anomaly-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.recent-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 10px;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.025);
  transition: background-color 0.15s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
  }

  &__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85rem;
    font-weight: 500;
  }

  &__meta {
    font-size: 0.72rem;
    color: rgba(255, 255, 255, 0.55);
    flex-shrink: 0;
  }
}

.anomaly-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  &--error {
    background: rgba(244, 63, 94, 0.1);
    border: 1px solid rgba(244, 63, 94, 0.22);
  }
  &--warning {
    background: rgba(245, 158, 11, 0.1);
    border: 1px solid rgba(245, 158, 11, 0.22);
  }
}

.healthy-state {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: auto 0;
  padding: 10px 4px;
}

.empty-card-state {
  font-size: 0.84rem;
  color: rgba(255, 255, 255, 0.45);
  margin: auto 0;
}

@container (max-width: 340px) {
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hero-headline {
    font-size: 1.05rem;
  }
}
</style>
