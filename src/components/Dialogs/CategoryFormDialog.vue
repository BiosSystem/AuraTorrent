<script setup lang="ts">
import { onBeforeMount, reactive, ref } from 'vue'
import { VForm } from 'vuetify/components/VForm'
import ServerPathField from '@/components/Core/ServerPathField.vue'
import { useDialog, useI18nUtils } from '@/composables'
import { HistoryKey } from '@/constants/vuetorrent'
import { useAppStore, useCategoryStore } from '@/stores'
import { Category } from '@/types/qbit/models'

const props = defineProps<{
  guid: string
  initialCategory?: Category
}>()

const emit = defineEmits<{
  submit: [Category]
}>()

const { t } = useI18nUtils()
const appStore = useAppStore()
const categoryStore = useCategoryStore()
const { isOpened } = useDialog(props.guid)

const isFormValid = ref(false)
const nameRules = [(v: string) => !!v || t('dialogs.category.nameRequired')]
const downloadPathField = ref<InstanceType<typeof ServerPathField>>()
const savePathField = ref<InstanceType<typeof ServerPathField>>()

const formData = reactive<Category>({
  name: '',
  savePath: '',
  downloadPathEnabled: false,
  downloadPath: '',
  ratioLimit: undefined,
  seedingTimeLimit: undefined,
  inactiveSeedingTimeLimit: undefined,
  shareLimitsMode: undefined,
})

const shareLimitsModeOptions = [
  { title: 'Default', value: 'Default' },
  { title: 'Match Any', value: 'MatchAny' },
  { title: 'Match All', value: 'MatchAll' },
]

async function submit() {
  if (!isFormValid.value) return

  savePathField.value?.saveValueToHistory()
  downloadPathField.value?.saveValueToHistory()

  if (props.initialCategory) {
    await categoryStore.editCategory(formData, props.initialCategory.name === formData.name ? undefined : props.initialCategory.name)
  } else {
    await categoryStore.createCategory(formData)
  }

  emit('submit', formData)

  close()
}

function close() {
  isOpened.value = false
}

onBeforeMount(() => {
  formData.name = props.initialCategory?.name || ''
  formData.savePath = props.initialCategory?.savePath || ''
  formData.downloadPathEnabled = props.initialCategory?.downloadPathEnabled || false
  formData.downloadPath = props.initialCategory?.downloadPath || ''
  formData.ratioLimit = props.initialCategory?.ratioLimit
  formData.seedingTimeLimit = props.initialCategory?.seedingTimeLimit
  formData.inactiveSeedingTimeLimit = props.initialCategory?.inactiveSeedingTimeLimit
  formData.shareLimitsMode = props.initialCategory?.shareLimitsMode
})
</script>

<template>
  <v-dialog v-model="isOpened">
    <v-card>
      <v-card-title>{{ $t(`dialogs.category.title.${initialCategory ? 'edit' : 'create'}`) }}</v-card-title>
      <v-card-text>
        <v-form ref="form" v-model="isFormValid" @submit.prevent @keydown.enter.prevent="submit">
          <v-text-field v-if="!!initialCategory" :model-value="initialCategory.name" disabled :label="$t('dialogs.category.oldName')" />
          <v-text-field v-model="formData.name" :rules="nameRules" :autofocus="!initialCategory" :label="$t('dialogs.category.name')" />
          <server-path-field ref="savePathField" v-model="formData.savePath" :history-key="HistoryKey.TORRENT_PATH" :title="t('dialogs.category.savePath')" hide-details>
            <template #prepend>
              <v-icon color="accent">mdi-content-save</v-icon>
            </template>
          </server-path-field>
          <v-checkbox v-model="formData.downloadPathEnabled" hide-details density="compact" :label="t('dialogs.category.downloadPathEnabled')" />
          <server-path-field
            ref="downloadPathField"
            v-model="formData.downloadPath"
            :history-key="HistoryKey.TORRENT_PATH"
            :title="t('dialogs.category.downloadPath')"
            :disabled="!formData.downloadPathEnabled"
            hide-details>
            <template #prepend>
              <v-icon color="accent">mdi-tray-arrow-down</v-icon>
            </template>
          </server-path-field>
          <v-scroll-x-transition>
            <div v-if="!!initialCategory && initialCategory.name !== formData.name" class="text-warning">
              <v-icon>mdi-alert</v-icon>
              {{ $t('dialogs.category.warnEdit') }}
            </div>
          </v-scroll-x-transition>

          <template v-if="appStore.isFeatureAvailable('5.3.0')">
            <v-divider class="my-4" />
            <div class="text-subtitle-2 mb-2">Category Share Limits (qBittorrent 5.3+)</div>
            <v-row dense>
              <v-col cols="12" sm="6">
                <v-text-field v-model.number="formData.ratioLimit" type="number" step="0.1" density="compact" label="Ratio Limit (-2 global, -1 unlimited)" clearable />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field v-model.number="formData.seedingTimeLimit" type="number" density="compact" label="Seeding Time (min, -2 global, -1 unlimited)" clearable />
              </v-col>
              <v-col cols="12" sm="6">
                <v-text-field v-model.number="formData.inactiveSeedingTimeLimit" type="number" density="compact" label="Inactive Seeding Time (min)" clearable />
              </v-col>
              <v-col cols="12" sm="6">
                <v-select v-model="formData.shareLimitsMode" :items="shareLimitsModeOptions" density="compact" label="Share Limits Mode" clearable />
              </v-col>
            </v-row>
          </template>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="error" @click="close">
          {{ $t('common.cancel') }}
        </v-btn>
        <v-btn color="accent" :disabled="!isFormValid" @click="submit">
          {{ $t('common.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped></style>
