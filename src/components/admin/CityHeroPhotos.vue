<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { Modal } from 'ant-design-vue'
import CityHeroImage from '../CityHeroImage.vue'
import CityHeroVisibilityBulk from './CityHeroVisibilityBulk.vue'
import CitySummaryEditor from './CitySummaryEditor.vue'
import LocationService from '../../service/LocationService'
import { fetchCityHeroPhotos, resolveCityHeroPhoto } from '../../service/cityHeroPhotos'
import { saveCityHeroPhoto, resetCityHeroPhoto, fetchCityHeroHistory, restoreCityHeroPhoto, setCityHeroVisibility } from '../../service/cityHeroAdminService'

const locations = ref([])
const defaults = ref([])
const overrides = ref({})
const selectedId = ref('')
const loading = ref(true)
const actionBusy = ref(false)
const bulkBusy = ref(false)
const summaryDirty = ref(false)
const summaryBusy = ref(false)
const busy = computed(() => actionBusy.value || bulkBusy.value || summaryBusy.value)
const ready = ref(false)
const conflict = ref(false)
const error = ref('')
const notice = ref('')
const history = ref([])
const historyLoading = ref(false)
const historyError = ref('')
const historyBefore = ref(null)
const historyCurrentRevision = ref(null)
let historyRequest = 0
const selectedFile = ref(null)
const fileInput = ref(null)
const objectUrl = ref('')
const imageFailed = ref(false)
const baseline = ref('{}')
const draft = reactive({})
const metadataFields = [
  { key: 'title', label: 'Название произведения', required: true },
  { key: 'author', label: 'Автор или правообладатель', required: true },
  { key: 'author_url', label: 'Ссылка на автора' },
  { key: 'source_page', label: 'Страница источника', required: true },
  { key: 'license', label: 'Лицензия или условия использования', required: true },
  { key: 'license_url', label: 'Ссылка на лицензию или разрешение', required: true },
  { key: 'rights_note', label: 'Особые условия или прежние изменения' },
]
const frames = [
  { key: 'crop', label: 'Компьютер', ratio: '1440 / 780', hint: '1440 × 780' },
  { key: 'mobile_crop', label: 'Телефон', ratio: '390 / 740', hint: '390 × 740' },
]
const currentLocation = computed(() => locations.value.find(location => location._id === selectedId.value))
const currentPhoto = computed(() => resolveCityHeroPhoto(selectedId.value, defaults.value, overrides.value))
const imageUrl = computed(() => objectUrl.value || currentPhoto.value?.image_url || '')
const currentHidden = computed(() => overrides.value[selectedId.value]?.hidden === true)
const hasOverride = computed(() => overrides.value[selectedId.value] && !overrides.value[selectedId.value].deleted)
const dirty = computed(() => !!selectedFile.value || JSON.stringify(draft) !== baseline.value)
const locationOptions = computed(() => locations.value.map(location => ({
  value: location._id,
  hasPhoto: !!resolveCityHeroPhoto(location._id, defaults.value, overrides.value),
  hidden: overrides.value[location._id]?.hidden === true,
  stale: location._id === selectedId.value && conflict.value,
  revision: overrides.value[location._id]?.revision ?? null,
  status: overrides.value[location._id]?.hidden ? 'Скрыто с главной' : overrides.value[location._id] && !overrides.value[location._id].deleted
    ? 'Изменён'
    : resolveCityHeroPhoto(location._id, defaults.value, overrides.value) ? '' : 'Без фото',
  label: location.name === location.shortName
    ? location.name
    : `${location.shortName || location.name} — ${location.name}`,
})))
const photoCount = computed(() => locations.value.filter(location =>
  resolveCityHeroPhoto(location._id, defaults.value, overrides.value)
).length)
let bulkHistoryChanged = false
function setBulkBusy(value) {
  bulkBusy.value = value
  if (!value && bulkHistoryChanged) {
    bulkHistoryChanged = false
    loadHistory()
  }
}
function applyVisibility(id, saved) {
  const next = { ...overrides.value }
  if (saved) next[id] = saved
  else delete next[id]
  overrides.value = next
  if (id === selectedId.value) {
    if (bulkBusy.value) bulkHistoryChanged = true
    else loadHistory()
  }
}
function applyBulkRefresh(id, saved) {
  const previousRevision = overrides.value[id]?.revision ?? null
  const changed = previousRevision !== (saved?.revision ?? null)
  applyVisibility(id, saved)
  if (id !== selectedId.value || !changed) return
  if (dirty.value || conflict.value) {
    conflict.value = true
    error.value = 'Фото изменено другим администратором. Черновик сохранён. Загрузите актуальную версию перед сохранением.'
  } else {
    fillDraft()
  }
}
async function toggleVisibility() {
  if (busy.value || conflict.value || !ready.value || !currentPhoto.value) return
  const id = selectedId.value
  const hidden = !currentHidden.value
  actionBusy.value = true
  error.value = ''; notice.value = ''
  try {
    const saved = await setCityHeroVisibility(id, hidden, overrides.value[id]?.revision ?? null)
    applyVisibility(id, saved)
    notice.value = hidden ? 'Фото убрано с главной.' : 'Фото снова показано на главной.'
  } catch (err) { error.value = errorMessage(err, 'Не удалось изменить видимость. Черновик оставлен на экране. Повторите попытку.') }
  finally { actionBusy.value = false }
}
function filterLocation(input, option) {
  return `${option.label} ${option.value}`.toLocaleLowerCase('ru').includes(input.trim().toLocaleLowerCase('ru'))
}
const cropValue = value => ({ x: value?.x ?? 50, y: value?.y ?? 50, zoom: value?.zoom ?? 1 })

function clearFile() {
  if (objectUrl.value) URL.revokeObjectURL(objectUrl.value)
  objectUrl.value = ''
  selectedFile.value = null
  if (fileInput.value) fileInput.value.value = ''
}
function fillDraft() {
  clearFile()
  const photo = currentPhoto.value
  for (const field of metadataFields) draft[field.key] = photo?.[field.key] || ''
  draft.crop = cropValue(photo?.crop)
  draft.mobile_crop = cropValue(photo?.mobile_crop)
  baseline.value = JSON.stringify(draft)
  conflict.value = false
  imageFailed.value = false
}
async function load() {
  loading.value = true
  ready.value = false
  error.value = ''
  try {
    const [response, photos] = await Promise.all([LocationService.fetchLocations(), fetchCityHeroPhotos()])
    if (!Array.isArray(response.data)) throw new Error('Некорректный список городов')
    locations.value = response.data.slice().sort((a, b) => (a.shortName || a.name).localeCompare(b.shortName || b.name, 'ru'))
    defaults.value = photos.defaults
    overrides.value = photos.overrides
    if (!locations.value.some(location => location._id === selectedId.value)) selectedId.value = locations.value[0]?._id || ''
    fillDraft()
    ready.value = true
    loadHistory()
  } catch (err) {
    error.value = errorMessage(err, 'Не удалось загрузить редактор. Проверьте соединение и повторите загрузку.')
  } finally { loading.value = false }
}
function applySummary({ id, summary }) {
  const location = locations.value.find(item => item._id === id)
  if (location) location.summary = summary
}
function confirmDiscard(action) {
  if (!dirty.value && !summaryDirty.value) return action()
  Modal.confirm({ title: 'Отменить несохранённые изменения?', content: 'Несохранённые изменения и выбранный файл будут потеряны.', okText: 'Отменить изменения', cancelText: 'Продолжить редактирование', onOk: action })
}
function selectLocation(id) {
  if (id === selectedId.value || busy.value) return
  confirmDiscard(() => { selectedId.value = id; summaryDirty.value = false; fillDraft(); error.value = ''; notice.value = ''; loadHistory() })
}
function chooseFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  error.value = ''
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    error.value = 'Выберите JPEG, PNG или WebP размером до 12 МБ.'
    event.target.value = ''
    return
  }
  clearFile()
  selectedFile.value = file
  objectUrl.value = URL.createObjectURL(file)
  imageFailed.value = false
  for (const field of metadataFields) draft[field.key] = ''
  draft.crop = cropValue()
  draft.mobile_crop = cropValue()
  notice.value = 'Новое фото: заполните его авторство и условия. Данные прежнего изображения очищены.'
}
function validUrl(value) {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}
function validate() {
  if (!imageUrl.value) return 'Сначала выберите фотографию.'
  if (imageFailed.value) return 'Фотография не открылась. Выберите другой файл или повторите загрузку.'
  for (const field of metadataFields) {
    if (field.required && !draft[field.key]?.trim()) return `Заполните поле «${field.label}».`
    if (['author_url', 'source_page', 'license_url'].includes(field.key) && draft[field.key] && !validUrl(draft[field.key].trim())) return `В поле «${field.label}» нужна полная ссылка http:// или https://.`
  }
  return ''
}
function errorMessage(err, fallback) {
  const status = err?.response?.status
  if (status === 401 || status === 403) return 'Доступ запрещён или сессия истекла. Войдите под учётной записью администратора, затем загрузите редактор заново.'
  if (status === 409) {
    conflict.value = true
    return 'Этот фон уже изменил другой администратор. Черновик сохранён на экране. Скопируйте нужные данные и загрузите актуальную версию перед повторной правкой.'
  }
  return err?.response?.data?.message || fallback
}
async function save() {
  if (busy.value || conflict.value || !ready.value) return
  error.value = validate()
  if (error.value) return
  actionBusy.value = true
  notice.value = ''
  try {
    const data = Object.fromEntries(metadataFields.map(field => [field.key, draft[field.key].trim()]))
    Object.assign(data, { crop: { ...draft.crop }, mobile_crop: { ...draft.mobile_crop }, revision: overrides.value[selectedId.value]?.revision ?? null })
    const saved = await saveCityHeroPhoto(selectedId.value, data, selectedFile.value)
    overrides.value = { ...overrides.value, [selectedId.value]: saved }
    fillDraft()
    loadHistory()
    notice.value = 'Фон сохранён. Можно продолжить редактирование или выбрать другой город.'
  } catch (err) { error.value = errorMessage(err, 'Не удалось сохранить. Черновик и файл оставлены: проверьте соединение и повторите сохранение.') }
  finally { actionBusy.value = false }
}
async function reset() {
  if (busy.value || conflict.value) return
  actionBusy.value = true
  error.value = ''
  notice.value = ''
  try {
    const result = await resetCityHeroPhoto(selectedId.value, overrides.value[selectedId.value]?.revision ?? null)
    overrides.value = { ...overrides.value, [selectedId.value]: result }
    fillDraft()
    loadHistory()
    notice.value = currentPhoto.value ? 'Восстановлены исходное фото, авторство и кадрирование.' : 'Настройка удалена. У этого города нет исходного фото: на главной будет стандартный фон.'
  } catch (err) { error.value = errorMessage(err, 'Не удалось восстановить фон. Текущая версия оставлена. Повторите попытку.') }
  finally { actionBusy.value = false }
}
const historyDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short',
  timeStyle: 'short',
})
const historyRows = computed(() => history.value.map(entry => {
  const photo = resolveCityHeroPhoto(selectedId.value, defaults.value, {
    [selectedId.value]: entry.revision === 'original' ? { deleted: true } : entry.state,
  })
  return {
    ...entry,
    photo,
    label: versionLabel(entry),
    time: versionTime(entry.createdAt),
    active: isActiveVersion(entry),
    title: photo?.title || (photo ? 'Исходная фотография' : 'Стандартный фон на главной'),
  }
}))
function isActiveVersion(entry) {
  return entry.revision === historyCurrentRevision.value ||
    (entry.revision === 'original' && historyCurrentRevision.value === null)
}
function versionLabel(entry) {
  return ({ hide: 'Фото убрано с главной', show: 'Фото показано на главной', save: 'Фон сохранён', reset: 'Возврат к исходному фону', restore: 'Версия восстановлена', legacy: 'Прежняя версия', original: 'Исходное состояние' })[entry.action] || 'Фон изменён'
}
function versionTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : historyDateFormatter.format(date)
}
async function loadHistory(append = false) {
  const id = selectedId.value
  const request = ++historyRequest
  if (!append) {
    history.value = []
    historyBefore.value = null
    historyCurrentRevision.value = overrides.value[id]?.revision ?? null
  }
  if (!id) return
  historyLoading.value = true
  historyError.value = ''
  try {
    const result = await fetchCityHeroHistory(id, append ? historyBefore.value : undefined)
    if (request !== historyRequest || id !== selectedId.value) return
    if (!Array.isArray(result.versions)) throw new Error('Invalid history')
    const rows = append ? [...history.value, ...result.versions] : result.versions
    const seen = new Set()
    history.value = rows.filter(entry => {
      if (seen.has(entry.revision)) return false
      seen.add(entry.revision)
      return true
    })
    historyBefore.value = result.nextBefore || null
    historyCurrentRevision.value = result.currentRevision ?? null
    if (!historyBefore.value && !history.value.some(entry => entry.revision === 'original')) {
      history.value.push({ revision: 'original', action: 'original', state: { deleted: true } })
    }
    if ((overrides.value[id]?.revision ?? null) !== historyCurrentRevision.value) {
      conflict.value = true
      error.value = 'Фон изменился после загрузки редактора. Черновик оставлен на экране. Загрузите актуальную версию перед сохранением или восстановлением.'
    }
  } catch (err) {
    if (request !== historyRequest || id !== selectedId.value) return
    historyError.value = errorMessage(err, 'Не удалось загрузить историю. Повторите попытку.')
  } finally {
    if (request === historyRequest) historyLoading.value = false
  }
}
function confirmRestore(entry) {
  if (busy.value || conflict.value || isActiveVersion(entry)) return
  const id = selectedId.value
  Modal.confirm({
    title: entry.revision === 'original' || entry.state?.deleted ? 'Вернуть исходный фон?' : 'Вернуть эту версию?',
    content: `${dirty.value ? 'Несохранённый черновик и выбранный файл будут потеряны. ' : ''}Фото, авторство, кадрирование и видимость этой версии будут восстановлены. ${entry.state?.hidden ? 'Фото будет скрыто с главной.' : 'Фото будет показано на главной, если оно есть.'} Действие появится в истории как новая версия.`,
    okText: 'Вернуть версию', cancelText: 'Отмена',
    onOk: () => { if (id === selectedId.value) return restoreVersion(entry) },
  })
}
async function restoreVersion(entry) {
  if (busy.value || conflict.value || !ready.value) return
  actionBusy.value = true
  error.value = ''
  notice.value = ''
  try {
    const saved = await restoreCityHeroPhoto(selectedId.value, overrides.value[selectedId.value]?.revision ?? null, entry.revision)
    overrides.value = { ...overrides.value, [selectedId.value]: saved }
    fillDraft()
    loadHistory()
    notice.value = `Версия восстановлена. Фото, авторство, кадрирование и видимость обновлены. ${currentHidden.value ? 'Фото скрыто с главной.' : 'Фото доступно на главной, если оно есть.'}`
  } catch (err) { error.value = errorMessage(err, 'Не удалось вернуть версию. Черновик оставлен на экране. Повторите попытку.') }
  finally { actionBusy.value = false }
}
function beforeUnload(event) { if (dirty.value || summaryDirty.value || busy.value) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(() => {
  if (busy.value) return false
  if (!dirty.value && !summaryDirty.value) return true
  return new Promise(resolve => Modal.confirm({ title: 'Уйти без сохранения?', content: 'Несохранённые изменения фона и описания будут потеряны.', okText: 'Уйти', cancelText: 'Остаться', onOk: () => resolve(true), onCancel: () => resolve(false) }))
})
onMounted(() => { load(); window.addEventListener('beforeunload', beforeUnload) })
onBeforeUnmount(() => { historyRequest++; clearFile(); window.removeEventListener('beforeunload', beforeUnload) })
</script>

<template>
  <section class="hero-editor" aria-labelledby="hero-editor-title">
    <div class="editor-heading">
      <div>
        <h2 id="hero-editor-title">Фоны и описания городов</h2>
        <p class="muted">Фотографии и тексты на главной странице</p>
      </div>
      <span v-if="ready" class="photo-count">
        {{ photoCount }} из {{ locations.length }} с фото
      </span>
    </div>
    <a-alert
      v-if="error && !ready"
      type="error"
      show-icon
      :message="error"
      class="feedback"
      role="alert"
    />
    <a-button v-if="!ready && !loading" @click="load">Повторить загрузку</a-button>
    <a-spin :spinning="loading">
      <div v-if="loading" class="loading-state" role="status">Загружаем города…</div>
      <div v-if="ready" class="editor-layout">
        <div class="bulk-toolbar">
          <CityHeroVisibilityBulk
            :options="locationOptions"
            :disabled="busy"
            @busy="setBulkBusy"
            @updated="applyVisibility"
            @refreshed="applyBulkRefresh"
          />
        </div>
        <div class="location-toolbar">
          <div class="location-control">
            <label for="hero-city-search">Город или регион</label>
            <a-select
              id="hero-city-search"
              :value="selectedId"
              :options="locationOptions"
              show-search
              size="large"
              :filter-option="filterLocation"
              :disabled="busy"
              placeholder="Выберите город"
              @change="selectLocation"
            >
              <template #option="option">
                <span style="display: block; white-space: normal">{{ option.label }}</span>
                <span v-if="option.status" style="display: block; color: #777; font-size: 12px">
                  {{ option.status }}
                </span>
              </template>
              <template #notFoundContent>
                <p class="muted" style="margin: 12px">Город или регион не найден</p>
              </template>
            </a-select>
          </div>
          <a-button
            class="btn_light upload-button"
            :disabled="busy || conflict || !currentLocation"
            @click="fileInput?.click()"
          >
            <MdiIcon name="paperclip" size="19px" />
            {{ imageUrl ? 'Заменить фото' : 'Выбрать фотографию' }}
          </a-button>
        </div>
        <CitySummaryEditor
          v-if="currentLocation"
          :key="selectedId"
          :location="currentLocation"
          :disabled="actionBusy || bulkBusy"
          @dirty="summaryDirty = $event"
          @busy="summaryBusy = $event"
          @saved="applySummary"
        />
        <div v-if="currentLocation" class="photo-form">
          <div class="visibility-toolbar">
            <a-tag :color="currentHidden ? 'orange' : 'green'" data-testid="hero-visibility-status">{{ currentHidden ? 'Фото скрыто с главной' : (currentPhoto ? 'Фото показано на главной' : 'На главной стандартный фон') }}</a-tag>
            <a-button v-if="currentPhoto" data-testid="hero-visibility-toggle" :disabled="busy || conflict" @click="toggleVisibility">{{ currentHidden ? 'Показать на главной' : 'Убрать фото с главной' }}</a-button>
            <span v-if="dirty" class="muted">Изменение видимости сохранит черновик на экране.</span>
          </div>
          <div class="file-details">
            <span class="muted">JPEG, PNG, WebP · до 12 МБ и 40 Мп · без анимации</span>
            <span v-if="dirty" role="status" class="draft-status changed">Не сохранено</span>
          </div>
          <a-alert
            v-if="!imageUrl"
            type="info"
            message="Для этой локации фото ещё не выбрано. На главной используется стандартный фон."
            show-icon
            class="feedback"
          />
          <fieldset :disabled="busy || conflict">
            <legend class="sr-only">Фотография и кадрирование</legend>
            <input
              id="hero-photo-file"
              ref="fileInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              @change="chooseFile"
            />
            <p v-if="selectedFile" class="file-name">{{ selectedFile.name }}</p>
            <div v-if="imageUrl" class="crop-grid">
              <section v-for="frame in frames" :key="frame.key" class="crop-panel">
                <h4>
                  {{ frame.label }}
                  <span class="muted">{{ frame.hint }}</span>
                </h4>
                <div
                  class="crop-preview"
                  :class="{ 'crop-preview-mobile': frame.key === 'mobile_crop' }"
                  :style="{ aspectRatio: frame.ratio }"
                >
                  <CityHeroImage
                    :src="imageUrl"
                    :alt="`Предпросмотр фона: ${frame.label}`"
                    :crop="draft.crop"
                    :mobile-crop="draft.mobile_crop"
                    :mode="frame.key === 'crop' ? 'desktop' : 'mobile'"
                    @error="imageFailed = true"
                    @load="imageFailed = false"
                  />
                  <span class="preview-caption" aria-hidden="true">
                    Выбирайте город
                    <br />
                    и планируйте путешествие
                  </span>
                </div>
                <label :for="`${frame.key}-x`">По горизонтали: {{ draft[frame.key].x }}%</label>
                <a-slider
                  :id="`${frame.key}-x`"
                  v-model:value="draft[frame.key].x"
                  :min="0"
                  :max="100"
                  :step="1"
                  :disabled="busy || conflict"
                  :aria-label-for-handle="`${frame.label}: по горизонтали`"
                />
                <label :for="`${frame.key}-y`">По вертикали: {{ draft[frame.key].y }}%</label>
                <a-slider
                  :id="`${frame.key}-y`"
                  v-model:value="draft[frame.key].y"
                  :min="0"
                  :max="100"
                  :step="1"
                  :disabled="busy || conflict"
                  :aria-label-for-handle="`${frame.label}: по вертикали`"
                />
                <label :for="`${frame.key}-zoom`">
                  Масштаб: {{ Number(draft[frame.key].zoom).toFixed(2) }}×
                </label>
                <a-slider
                  :id="`${frame.key}-zoom`"
                  v-model:value="draft[frame.key].zoom"
                  :min="1"
                  :max="3"
                  :step="0.01"
                  :disabled="busy || conflict"
                  :aria-label-for-handle="`${frame.label}: масштаб`"
                />
                <a-button
                  class="center-crop"
                  type="text"
                  size="small"
                  :disabled="busy || conflict"
                  @click="draft[frame.key] = cropValue()"
                >
                  Сбросить кадр
                </a-button>
              </section>
            </div>
            <p v-if="imageUrl" class="muted">
              Подвиньте фото и настройте масштаб для каждого экрана. Высота фона на главной зависит
              от размера экрана.
            </p>
            <div class="rights-section">
              <h3>Авторство и права</h3>
              <p class="muted">
                Укажите источник и разрешение для этой фотографии. Поля со звёздочкой обязательны.
              </p>
              <div class="metadata-grid">
                <div
                  v-for="field in metadataFields"
                  :key="field.key"
                  class="metadata-field"
                  :class="{ 'full-width': field.key === 'rights_note' }"
                >
                  <label :for="`hero-${field.key}`">
                    {{ field.label }}{{ field.required ? ' *' : '' }}
                  </label>
                  <a-textarea
                    v-if="field.key === 'rights_note'"
                    :id="`hero-${field.key}`"
                    v-model:value="draft[field.key]"
                    :rows="2"
                    :maxlength="1500"
                    :disabled="busy || conflict"
                  />
                  <a-input
                    v-else
                    size="large"
                    :id="`hero-${field.key}`"
                    v-model:value="draft[field.key]"
                    :required="field.required"
                    :maxlength="2000"
                    :disabled="busy || conflict"
                  />
                </div>
              </div>
            </div>
          </fieldset>
          <a-alert
            v-if="error"
            type="error"
            show-icon
            :message="error"
            class="feedback"
            role="alert"
          />
          <a-alert
            v-if="notice"
            type="success"
            show-icon
            :message="notice"
            class="feedback"
            role="status"
          />
          <div class="form-actions">
            <a-button
              type="primary"
              class="lets_go_btn"
              :loading="busy"
              :disabled="!dirty || conflict || !imageUrl"
              @click="save"
            >
              Сохранить фон
            </a-button>
            <a-button
              :disabled="busy || !dirty || conflict"
              @click="
                confirmDiscard(() => {
                  fillDraft()
                  error = ''
                  notice = ''
                })
              "
            >
              Отменить правки
            </a-button>
            <a-popconfirm
              v-if="hasOverride"
              title="Восстановить исходный фон?"
              description="Несохранённые правки будут потеряны. Исходный фон будет восстановлен новой версией. Текущая видимость на главной сохранится."
              ok-text="Восстановить"
              cancel-text="Отмена"
              @confirm="reset"
            >
              <a-button danger :disabled="busy || conflict">Вернуть исходный фон</a-button>
            </a-popconfirm>
            <a-button v-if="conflict" :disabled="busy" @click="confirmDiscard(load)">
              Загрузить актуальную версию
            </a-button>
          </div>
          <section
            class="history-section"
            aria-labelledby="hero-history-title"
            :aria-busy="historyLoading"
          >
            <div class="history-heading">
              <h3 id="hero-history-title">История фона</h3>
              <a-button
                type="text"
                size="small"
                :disabled="busy || historyLoading"
                @click="loadHistory()"
              >
                Обновить
              </a-button>
            </div>
            <p class="muted">Фото, авторство, кадрирование и видимость каждой сохранённой версии.</p>
            <a-alert
              v-if="historyError"
              type="error"
              show-icon
              :message="historyError"
              class="feedback"
              role="alert"
            />
            <a-button
              v-if="historyError"
              :disabled="historyLoading || busy"
              @click="loadHistory(!!history.length)"
            >
              Повторить загрузку истории
            </a-button>
            <p v-if="historyLoading" class="muted" role="status">Загружаем историю…</p>
            <ol v-if="historyRows.length" class="history-list">
              <li
                v-for="entry in historyRows"
                :key="entry.revision"
                :data-revision="entry.revision"
                class="history-entry"
              >
                <div class="history-preview">
                  <CityHeroImage
                    v-if="entry.photo"
                    :src="entry.photo.image_url"
                    :crop="entry.photo.crop"
                    :mobile-crop="entry.photo.mobile_crop"
                    mode="desktop"
                    loading="lazy"
                    alt=""
                  />
                  <span v-else class="muted">Без фото</span>
                </div>
                <div class="history-details">
                  <div class="history-title">
                    <strong>{{ entry.label }}</strong>
                    <span v-if="entry.active" class="history-active">Текущая</span>
                  </div>
                  <time v-if="entry.time" :datetime="entry.createdAt" class="muted">
                    {{ entry.time }}
                  </time>
                  <p class="muted">{{ entry.title }}</p>
                  <p class="muted">{{ entry.state?.hidden ? 'Скрыто с главной' : 'Показано на главной, если есть фото' }}</p>
                  <p v-if="entry.photo?.author" class="muted">{{ entry.photo.author }}</p>
                </div>
                <a-button
                  size="small"
                  class="history-restore"
                  :disabled="busy || conflict || historyLoading || entry.active"
                  :aria-label="`Вернуть версию: ${entry.label} ${entry.time}`"
                  @click="confirmRestore(entry)"
                >
                  Вернуть
                </a-button>
              </li>
            </ol>
            <p v-else-if="!historyLoading && !historyError" class="muted">
              Сохранённых версий пока нет.
            </p>
            <a-button
              v-if="historyBefore && !historyError"
              :loading="historyLoading"
              :disabled="busy"
              @click="loadHistory(true)"
            >
              Показать более ранние
            </a-button>
          </section>
        </div>
      </div>
    </a-spin>
  </section>
</template>

<style scoped>
.hero-editor {
  padding: 8px 0 32px;
  min-width: 0;
}
.editor-heading {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 24px;
}
.photo-count {
  color: #666;
  font-size: 13px;
}
.editor-heading h2,
.rights-section h3 {
  margin: 0;
}
.editor-heading p {
  margin: 4px 0 0;
}
.editor-layout,
.photo-form,
.crop-panel {
  min-width: 0;
}
.bulk-toolbar { margin-bottom: 16px; }
.visibility-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 16px 0; }
.visibility-toolbar :deep(.ant-btn), .bulk-toolbar :deep(.ant-btn) { height: auto; min-height: 40px; white-space: normal; }
.location-toolbar {
  display: flex;
  align-items: flex-end;
  gap: 16px;
}
.location-control {
  flex: 1;
  min-width: 0;
}
.location-control > label {
  margin-top: 0;
}
.location-control :deep(.ant-select) {
  width: 100%;
}
.upload-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: auto;
  min-height: 40px;
  flex-shrink: 0;
}
.file-details {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 12px 0 20px;
}
.draft-status {
  flex-shrink: 0;
  font-size: 12px;
  border-radius: 8px;
  padding: 6px 10px;
}
.draft-status.changed {
  background: #fff1e6;
  color: #a84200;
}
.feedback {
  margin: 16px 0;
}
.loading-state {
  min-height: 180px;
  display: grid;
  place-items: center;
  color: #666;
  font-size: 14px;
}
.muted {
  color: #666;
  font-size: 13px;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
label {
  display: block;
  margin: 10px 0 6px;
  font-size: 13px;
}
.file-name {
  font-size: 13px;
  overflow-wrap: anywhere;
  margin: 10px 0;
}
.crop-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(200px, 0.45fr);
  gap: 28px;
  padding: 20px;
  background: rgba(18, 32, 51, 0.04);
  border-radius: 8px;
  border: 1px solid rgba(18, 32, 51, 0.08);
}
h4 {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
}
h4 .muted {
  margin-left: auto;
  font-size: 11px;
  font-weight: 400;
}
.crop-preview {
  position: relative;
  overflow: hidden;
  background: #e8e8e8;
  border-radius: 8px;
  isolation: isolate;
}
.crop-preview > :deep(.photo-frame) {
  position: absolute;
  inset: 0;
}
.crop-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  position: absolute;
  inset: 0;
}
.crop-preview-mobile {
  width: min(100%, 180px);
  margin: 0 auto;
}
.preview-caption {
  position: absolute;
  left: 7%;
  top: 12%;
  right: 7%;
  color: white;
  font-size: clamp(12px, 1.3vw, 18px);
  font-weight: 600;
  line-height: 1.3;
  text-shadow: 0 1px 6px #000;
  pointer-events: none;
}
.crop-preview-mobile .preview-caption {
  font-size: 11px;
}
.crop-panel :deep(.ant-slider) {
  margin: 12px 6px 20px;
}
.crop-panel :deep(.ant-slider-handle:focus-visible) {
  outline: 2px solid #ff6600;
  outline-offset: 5px;
}
.center-crop {
  color: #b74a00;
  text-transform: none;
}
.rights-section {
  border-top: 1px solid #eee;
  margin-top: 28px;
  padding-top: 24px;
}
.rights-section h3 {
  font-size: 19px;
}
.rights-section p {
  margin: 6px 0 12px;
}
.metadata-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 16px;
}
.metadata-field {
  min-width: 0;
}
.metadata-field.full-width {
  grid-column: 1/-1;
}
.form-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid #eee;
}
.form-actions :deep(.ant-btn) {
  white-space: normal;
  height: auto;
  min-height: 42px;
}
.history-section {
  margin-top: 28px;
  padding-top: 24px;
  border-top: 1px solid #eee;
}
.history-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.history-heading h3 {
  margin: 0;
  font-size: 19px;
}
.history-section > p {
  margin: 6px 0 12px;
}
.history-list {
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}
.history-entry {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid #eee;
}
.history-preview {
  flex: 0 0 96px;
  height: 58px;
  border-radius: 6px;
  overflow: hidden;
  background: #f2f2f2;
  display: grid;
  place-items: center;
}
.history-preview > :deep(.photo-frame) {
  width: 100%;
  height: 100%;
}
.history-details {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.history-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.history-details p {
  margin: 2px 0 0;
}
.history-active {
  font-size: 11px;
  font-weight: 400;
  color: #526243;
  background: #edf3e7;
  padding: 2px 7px;
  border-radius: 6px;
}
.history-restore {
  flex-shrink: 0;
}
@media (max-width: 420px) {
  .history-entry {
    flex-wrap: wrap;
    gap: 10px;
  }
  .history-preview {
    flex-basis: 72px;
    height: 48px;
  }
  .history-details {
    flex-basis: calc(100% - 82px);
  }
  .history-restore {
    margin-left: 82px;
  }
}
@media (max-width: 1000px) {
  .crop-grid {
    gap: 20px;
    padding: 16px;
    grid-template-columns: minmax(0, 1fr) minmax(160px, 0.5fr);
  }
  .crop-preview-mobile {
    width: 150px;
  }
}
@media (max-width: 700px) {
  .editor-heading {
    margin-bottom: 20px;
  }
  .location-toolbar {
    flex-wrap: wrap;
    gap: 12px;
  }
  .location-control {
    flex-basis: 100%;
  }
  .file-details {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .crop-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    padding: 14px;
  }
  .crop-preview-mobile {
    width: 160px;
  }
  .crop-panel + .crop-panel {
    border-top: 1px solid #ddd;
    padding-top: 20px;
  }
  .metadata-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .form-actions :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
