<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { Modal } from 'ant-design-vue'
import CityHeroImage from '../CityHeroImage.vue'
import LocationService from '../../service/LocationService'
import { fetchCityHeroPhotos, resolveCityHeroPhoto } from '../../service/cityHeroPhotos'
import { saveCityHeroPhoto, resetCityHeroPhoto } from '../../service/cityHeroAdminService'

const locations = ref([])
const defaults = ref([])
const overrides = ref({})
const query = ref('')
const selectedId = ref('')
const loading = ref(true)
const busy = ref(false)
const ready = ref(false)
const conflict = ref(false)
const error = ref('')
const notice = ref('')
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
const hasOverride = computed(() => overrides.value[selectedId.value] && !overrides.value[selectedId.value].deleted)
const dirty = computed(() => !!selectedFile.value || JSON.stringify(draft) !== baseline.value)
const filteredLocations = computed(() => {
  const search = query.value.trim().toLocaleLowerCase('ru')
  return locations.value.filter(location => `${location.shortName} ${location.name}`.toLocaleLowerCase('ru').includes(search))
})
const photoCount = computed(() => locations.value.filter(location => resolveCityHeroPhoto(location._id, defaults.value, overrides.value)).length)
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
  } catch (err) {
    error.value = errorMessage(err, 'Не удалось загрузить редактор. Проверьте соединение и повторите загрузку.')
  } finally { loading.value = false }
}
function confirmDiscard(action) {
  if (!dirty.value) return action()
  Modal.confirm({ title: 'Отменить несохранённые изменения?', content: 'Черновик и выбранный файл будут потеряны.', okText: 'Отменить изменения', cancelText: 'Продолжить редактирование', onOk: action })
}
function selectLocation(id) {
  if (id === selectedId.value || busy.value) return
  confirmDiscard(() => { selectedId.value = id; fillDraft(); error.value = ''; notice.value = '' })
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
  busy.value = true
  notice.value = ''
  try {
    const data = Object.fromEntries(metadataFields.map(field => [field.key, draft[field.key].trim()]))
    Object.assign(data, { crop: { ...draft.crop }, mobile_crop: { ...draft.mobile_crop }, revision: overrides.value[selectedId.value]?.revision ?? null })
    const saved = await saveCityHeroPhoto(selectedId.value, data, selectedFile.value)
    overrides.value = { ...overrides.value, [selectedId.value]: saved }
    fillDraft()
    notice.value = 'Фон сохранён. Можно продолжить редактирование или выбрать другой город.'
  } catch (err) { error.value = errorMessage(err, 'Не удалось сохранить. Черновик и файл оставлены: проверьте соединение и повторите сохранение.') }
  finally { busy.value = false }
}
async function reset() {
  if (busy.value || conflict.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const result = await resetCityHeroPhoto(selectedId.value, overrides.value[selectedId.value]?.revision ?? null)
    overrides.value = { ...overrides.value, [selectedId.value]: result }
    fillDraft()
    notice.value = currentPhoto.value ? 'Восстановлены исходное фото, авторство и кадрирование.' : 'Настройка удалена. У этого города нет исходного фото: на главной будет стандартный фон.'
  } catch (err) { error.value = errorMessage(err, 'Не удалось восстановить фон. Текущая версия оставлена. Повторите попытку.') }
  finally { busy.value = false }
}
function beforeUnload(event) { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
onBeforeRouteLeave(() => {
  if (busy.value) return false
  if (!dirty.value) return true
  return new Promise(resolve => Modal.confirm({ title: 'Уйти без сохранения?', content: 'Изменения фона будут потеряны.', okText: 'Уйти', cancelText: 'Остаться', onOk: () => resolve(true), onCancel: () => resolve(false) }))
})
onMounted(() => { load(); window.addEventListener('beforeunload', beforeUnload) })
onBeforeUnmount(() => { clearFile(); window.removeEventListener('beforeunload', beforeUnload) })
</script>

<template>
  <section class="hero-editor" aria-labelledby="hero-editor-title">
    <h2 id="hero-editor-title">Фоны городов</h2>
    <p>Фотография первого экрана главной. Кадрирование и права сохраняются отдельно для каждого города.</p>
    <a-alert v-if="error && !ready" type="error" show-icon :message="error" class="feedback" role="alert" />
    <a-button v-if="!ready && !loading" @click="load">Повторить загрузку</a-button>
    <a-spin :spinning="loading">
      <div v-if="ready" class="editor-layout">
        <aside class="location-picker">
          <label for="hero-city-search">Поиск города или региона</label>
          <a-input id="hero-city-search" v-model:value="query" placeholder="Например, Балезино или Удмуртская" allow-clear :disabled="busy" />
          <p class="muted">{{ locations.length }} локаций · {{ photoCount }} с фото<br>Найдено: {{ filteredLocations.length }}</p>
          <div class="location-list" aria-label="Города">
            <button v-for="location in filteredLocations" :key="location._id" type="button" :disabled="busy"
              class="location-option" :class="{ selected: selectedId === location._id }" :aria-pressed="selectedId === location._id" @click="selectLocation(location._id)">
              <strong>{{ location.shortName || location.name }}</strong>
              <span>{{ location.name }}</span>
              <span class="muted">{{ overrides[location._id] && !overrides[location._id].deleted ? 'Изменён' : resolveCityHeroPhoto(location._id, defaults, overrides) ? 'Исходное фото' : 'Нет фото' }}</span>
            </button>
            <a-empty v-if="!filteredLocations.length" description="Город или регион не найден" />
          </div>
        </aside>
        <div v-if="currentLocation" class="photo-form">
          <h3>{{ currentLocation.shortName || currentLocation.name }}</h3>
          <p class="muted">{{ currentLocation.name }}</p>
          <a-alert v-if="!imageUrl" type="info" message="Для этой локации фото ещё не выбрано. На главной используется стандартный фон." show-icon class="feedback" />
          <fieldset :disabled="busy || conflict">
            <legend>Фотография</legend>
            <label class="file-label" for="hero-photo-file">Загрузить или заменить фото</label>
            <a-button :disabled="busy || conflict" @click="fileInput?.click()">Выбрать фотографию</a-button>
            <input id="hero-photo-file" ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp" hidden @change="chooseFile">
            <p class="muted">JPEG, PNG или WebP, до 12 МБ и 40 мегапикселей. Без анимации. {{ selectedFile ? `Выбран файл: ${selectedFile.name}` : 'Текущее фото сохранится, если не выбирать новый файл.' }}</p>
            <div v-if="imageUrl" class="crop-grid">
              <section v-for="frame in frames" :key="frame.key" class="crop-panel">
                <h4>{{ frame.label }} <span class="muted">{{ frame.hint }}</span></h4>
                <div class="crop-preview" :class="{ 'crop-preview-mobile': frame.key === 'mobile_crop' }" :style="{ aspectRatio: frame.ratio }">
                  <CityHeroImage :src="imageUrl" :alt="`Предпросмотр фона: ${frame.label}`" :crop="draft.crop" :mobile-crop="draft.mobile_crop" :mode="frame.key === 'crop' ? 'desktop' : 'mobile'" @error="imageFailed = true" @load="imageFailed = false" />
                  <span class="preview-caption" aria-hidden="true">Выбирайте город<br>и планируйте путешествие</span>
                </div>
                <label :for="`${frame.key}-x`">По горизонтали: {{ draft[frame.key].x }}%</label>
                <input :id="`${frame.key}-x`" v-model.number="draft[frame.key].x" type="range" min="0" max="100" step="1">
                <label :for="`${frame.key}-y`">По вертикали: {{ draft[frame.key].y }}%</label>
                <input :id="`${frame.key}-y`" v-model.number="draft[frame.key].y" type="range" min="0" max="100" step="1">
                <label :for="`${frame.key}-zoom`">Масштаб: {{ Number(draft[frame.key].zoom).toFixed(2) }}×</label>
                <input :id="`${frame.key}-zoom`" v-model.number="draft[frame.key].zoom" type="range" min="1" max="3" step="0.01">
                <a-button size="small" :disabled="busy || conflict" @click="draft[frame.key] = cropValue()">По центру, масштаб 1×</a-button>
              </section>
            </div>
            <p v-if="imageUrl" class="muted">Ползунки перемещают изображение внутри кадра. Если по одной оси движения не видно, увеличьте масштаб. Пропорции предпросмотра ориентировочные: высота главной зависит от экрана.</p>
            <h4 class="rights-heading">Авторство и условия использования</h4>
            <p>Укажите данные именно этой фотографии. Можно использовать свой источник и собственное разрешение, не только Wikimedia.</p>
            <div v-for="field in metadataFields" :key="field.key" class="metadata-field">
              <label :for="`hero-${field.key}`">{{ field.label }}{{ field.required ? ' *' : '' }}</label>
              <a-textarea v-if="field.key === 'rights_note'" :id="`hero-${field.key}`" v-model:value="draft[field.key]" :rows="2" :maxlength="1500" :disabled="busy || conflict" />
              <a-input v-else :id="`hero-${field.key}`" v-model:value="draft[field.key]" :required="field.required" :maxlength="2000" :disabled="busy || conflict" />
            </div>
          </fieldset>
          <a-alert v-if="error" type="error" show-icon :message="error" class="feedback" role="alert" />
          <a-alert v-if="notice" type="success" show-icon :message="notice" class="feedback" role="status" />
          <div class="form-actions">
            <a-button type="primary" :loading="busy" :disabled="!dirty || conflict || !imageUrl" @click="save">Сохранить фон</a-button>
            <a-button :disabled="busy || !dirty || conflict" @click="confirmDiscard(() => { fillDraft(); error = ''; notice = '' })">Отменить правки</a-button>
            <a-popconfirm v-if="hasOverride" title="Восстановить исходный фон?" description="Загруженное фото, кадрирование и правки авторства будут удалены." ok-text="Восстановить" cancel-text="Отмена" @confirm="reset">
              <a-button danger :disabled="busy || conflict">Вернуть исходный фон</a-button>
            </a-popconfirm>
            <a-button v-if="conflict" :disabled="busy" @click="confirmDiscard(load)">Загрузить актуальную версию</a-button>
          </div>
          <p v-if="dirty" class="muted" role="status">Есть несохранённые изменения.</p>
        </div>
      </div>
    </a-spin>
  </section>
</template>

<style scoped>
.hero-editor { padding: 8px 0 32px; min-width: 0; }
.editor-layout { display: grid; grid-template-columns: minmax(190px, 260px) minmax(0, 1fr); gap: 24px; }
.feedback { margin: 12px 0; }
.location-picker, .photo-form, .crop-panel { min-width: 0; }
.location-list { max-height: 760px; overflow-y: auto; border: 1px solid #ddd; border-radius: 6px; }
.location-option { width: 100%; display: flex; flex-direction: column; gap: 4px; text-align: left; background: white; border: 0; border-bottom: 1px solid #eee; padding: 12px; cursor: pointer; color: #242424; overflow-wrap: anywhere; }
.location-option.selected { background: #edf6f5; box-shadow: inset 3px 0 #245159; }
.location-option:hover { background: #f3f7f7; }
.location-option:focus-visible { outline: 2px solid #245159; outline-offset: -2px; }
.location-option span { font-size: 12px; }
.muted { color: #626262; font-size: 13px; overflow-wrap: anywhere; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
legend { font-size: 17px; font-weight: 600; margin: 16px 0 10px; }
label, .file-label { display: block; margin: 8px 0 4px; }
input[type=file] { width: 100%; max-width: 100%; font-size: 13px; }
input[type=range] { display: block; width: 100%; min-height: 30px; accent-color: #245159; }
.crop-grid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 20px; margin-top: 20px; }
h4 { margin-bottom: 8px; } h4 .muted { display: block; font-weight: 400; }
.crop-preview { position: relative; overflow: hidden; background: #eee; border-radius: 6px; isolation: isolate; }
.crop-preview > :deep(.photo-frame) { position: absolute; inset: 0; }
.crop-preview img { width: 100%; height: 100%; object-fit: cover; display: block; position: absolute; inset: 0; }
.crop-preview-mobile { max-width: 210px; }
.preview-caption { position: absolute; left: 7%; top: 12%; right: 7%; color: white; font-size: clamp(11px, 1.4vw, 18px); font-weight: 600; line-height: 1.3; text-shadow: 0 1px 6px #000; pointer-events: none; }
.metadata-field { margin-bottom: 12px; }
.form-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
.form-actions button { white-space: normal; height: auto; min-height: 34px; }
@media (max-width: 800px) {
  .editor-layout { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .location-list { max-height: 220px; }
}
@media (max-width: 400px) {
  .crop-grid { grid-template-columns: minmax(0, 1fr); }
  .crop-preview-mobile { max-width: 160px; }
}
</style>
