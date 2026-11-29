<script setup>
import { computed, ref } from 'vue'
import { fetchCityHeroPhotos, resolveCityHeroPhoto } from '../../service/cityHeroPhotos'
import { setCityHeroVisibility } from '../../service/cityHeroAdminService'

const props = defineProps({ options: { type: Array, required: true }, disabled: Boolean })
const emit = defineEmits(['updated', 'refreshed', 'busy'])
const open = ref(false)
const running = ref(false)
const hidden = ref(true)
const selected = ref([])
const search = ref('')
const results = ref([])
const refreshError = ref('')
const eligible = computed(() => props.options.filter(row => row.hasPhoto && row.hidden !== hidden.value && !row.stale))
const visible = computed(() => eligible.value.filter(row => row.label.toLocaleLowerCase('ru').includes(search.value.trim().toLocaleLowerCase('ru'))))
const failures = computed(() => results.value.filter(row => !row.ok))
const retryFailures = computed(() => failures.value.filter(row => row.retryable !== false))
const stale = computed(() => failures.value.some(row => row.status === 409))
function begin() {
  hidden.value = true
  selected.value = []
  search.value = ''
  results.value = []
  refreshError.value = ''
  open.value = true
}
function close() {
  if (!running.value) open.value = false
}
function selectVisible() {
  selected.value = [...new Set([...selected.value, ...visible.value.map(row => row.value)])]
}
function toggle(id, checked) {
  selected.value = checked ? [...new Set([...selected.value, id])] : selected.value.filter(value => value !== id)
}
async function run(retry = false) {
  if (running.value || props.disabled || (retry && stale.value)) return
  const targets = retry
    ? retryFailures.value.map(row => ({ ...row }))
    : selected.value
      .map(id => ({ ...eligible.value.find(row => row.value === id), id }))
      .filter(row => row.value)
  if (!targets.length) return
  running.value = true
  emit('busy', true)
  refreshError.value = ''
  if (!retry) results.value = []
  try {
    for (const target of targets) {
      let result
      try {
        const saved = await setCityHeroVisibility(target.id, hidden.value, target.revision ?? null)
        emit('updated', target.id, saved)
        result = { ...target, ok: true }
      } catch (err) {
        const status = err?.response?.status
        const message = status === 409 ? 'Версия изменилась. Обновите версии перед повтором.'
          : [401, 403].includes(status) ? 'Сессия истекла или нет доступа. Войдите администратором.'
            : err?.response?.data?.message || 'Ошибка соединения. Можно повторить.'
        result = { ...target, ok: false, status, message }
      }
      results.value = [...results.value.filter(row => row.id !== target.id), result]
    }
  } finally {
    running.value = false
    emit('busy', false)
  }
}
async function refreshFailed() {
  if (running.value) return
  running.value = true
  emit('busy', true)
  refreshError.value = ''
  try {
    const photos = await fetchCityHeroPhotos()
    for (const row of failures.value) {
      const saved = photos.overrides[row.id]
      emit('refreshed', row.id, saved || null)
      row.revision = saved?.revision ?? null
      row.status = undefined
      row.retryable = true
      if (!resolveCityHeroPhoto(row.id, photos.defaults, photos.overrides)) {
        row.retryable = false
        row.message = 'Фото больше нет. Повтор недоступен.'
        continue
      }
      row.message = `Версия обновлена. Повтор ${hidden.value ? 'скроет' : 'покажет'} текущее фото.`
      if ((saved?.hidden === true) === hidden.value) {
        row.ok = true
        row.message = hidden.value ? 'Уже скрыто другим администратором.' : 'Уже показано другим администратором.'
      }
    }
  } catch { refreshError.value = 'Не удалось обновить версии. Повторите загрузку.' }
  finally {
    running.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <a-button data-testid="hero-bulk-open" :disabled="disabled" @click="begin">
    Выбрать несколько городов
  </a-button>
  <a-modal
    :open="open"
    :title="hidden ? 'Убрать фото с главной' : 'Показать фото на главной'"
    :footer="null"
    :closable="!running"
    :mask-closable="!running"
    :keyboard="!running"
    :width="600"
    @cancel="close"
  >
    <p>
      Отметьте города в списке. Скрытые фотографии останутся в редакторе и истории.
    </p>
    <template v-if="!results.length">
      <a-radio-group
        v-model:value="hidden"
        :disabled="running"
        class="bulk-mode"
        @change="selected = []"
      >
        <a-radio :value="true">Убрать с главной</a-radio>
        <a-radio :value="false">Показать на главной</a-radio>
      </a-radio-group>
      <label for="hero-bulk-search">Поиск по городу или региону</label>
      <a-input
        id="hero-bulk-search"
        v-model:value="search"
        allow-clear
        :disabled="running"
        placeholder="Название города или региона"
      />
      <div class="bulk-tools">
        <span role="status">Выбрано: {{ selected.length }} · Доступно: {{ eligible.length }}</span>
        <a-button
          size="small"
          :disabled="running || !visible.length"
          @click="selectVisible"
        >
          Выбрать найденные
        </a-button>
        <a-button size="small" :disabled="running || !selected.length" @click="selected = []">
          Снять выбор
        </a-button>
      </div>
      <div class="bulk-list" :aria-label="hidden ? 'Города для скрытия' : 'Города для показа'">
        <div
          v-for="row in visible"
          :key="row.value"
          :data-city-id="row.value"
          class="bulk-row"
        >
          <a-checkbox
            :checked="selected.includes(row.value)"
            :disabled="running"
            @change="toggle(row.value, $event.target.checked)"
          >
            {{ row.label }}
          </a-checkbox>
        </div>
        <p v-if="!visible.length">
          {{ eligible.length ? 'Город или регион не найден.' : (hidden ? 'Нет доступных фото: они уже скрыты или отсутствуют.' : 'Нет скрытых фото для показа.') }}
        </p>
      </div>
    </template>
    <div v-if="results.length" aria-live="polite" data-testid="hero-bulk-result">
      <p>
        Успешно: {{ results.filter(row => row.ok).length }}. Не удалось: {{ failures.length }}.
        {{ running ? 'Выполняем…' : '' }}
      </p>
      <ul class="bulk-results">
        <li v-for="row in results" :key="row.id">
          {{ row.label }} — {{ row.ok ? (row.message || (hidden ? 'Фото скрыто' : 'Фото показано')) : row.message }}
        </li>
      </ul>
      <p v-if="stale">
        Повтор заблокирован: сначала обновите изменившиеся версии.
        Затем подтвердите повтор для неуспешных городов.
      </p>
      <a-button v-if="stale" :disabled="running" @click="refreshFailed">
        Обновить версии неуспешных
      </a-button>
    </div>
    <a-alert v-if="refreshError" type="error" :message="refreshError" role="alert" />
    <div class="bulk-actions">
      <a-button :disabled="running" @click="close">
        {{ results.length ? 'Закрыть' : 'Отмена' }}
      </a-button>
      <a-button
        v-if="!results.length"
        type="primary"
        :loading="running"
        :disabled="!selected.length || disabled"
        data-testid="hero-bulk-submit"
        @click="run()"
      >
        {{ hidden ? 'Убрать фото' : 'Показать фото' }} ({{ selected.length }})
      </a-button>
      <a-button
        v-else-if="failures.length"
        type="primary"
        :loading="running"
        :disabled="stale || disabled || !retryFailures.length"
        data-testid="hero-bulk-retry"
        @click="run(true)"
      >
        Повторить неуспешные ({{ retryFailures.length }})
      </a-button>
    </div>
  </a-modal>
</template>

<style scoped>
.bulk-mode { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
.bulk-tools, .bulk-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 16px 0; align-items: center; }
.bulk-list, .bulk-results { max-height: 40vh; overflow: auto; overflow-wrap: anywhere; }
.bulk-row { display: block; padding: 10px 0; }
.bulk-row :deep(.ant-checkbox-wrapper) { align-items: flex-start; }
.bulk-actions { justify-content: flex-end; }
.bulk-actions :deep(.ant-btn), .bulk-tools :deep(.ant-btn) { height: auto; min-height: 32px; white-space: normal; }
</style>
