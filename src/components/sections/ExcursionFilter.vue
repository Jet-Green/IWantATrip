<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import ruLocale from 'ant-design-vue/es/date-picker/locale/ru_RU'
import 'dayjs/locale/ru'
import CatalogFilterDialog from '../CatalogFilterDialog.vue'
import { useExcursion } from '../../stores/excursion.js'
import { useAppState } from '../../stores/appState'
import { useLocations } from '../../stores/locations.js'
import ExcursionService from '../../service/ExcursionService.js'

dayjs.locale('ru')
const props = defineProps({ search: String })
const route = useRoute()
const router = useRouter()
const excursionStore = useExcursion()
const appStateStore = useAppState()
const locationsStore = useLocations()
const defaults = () => ({ start: '', end: '', query: '', type: '', directionType: '', directionPlace: '', minAge: '', havePrices: false, withTimes: 'все' })
const draft = reactive(defaults())
const applied = ref(defaults())
const open = ref(false)
const calendarOpen = ref(false)
const calendarDate = ref(dayjs())
const loading = ref(false)
const error = ref('')
const datePickerOpen = ref(false)
const calendarCache = new Map()
const calendarLoaded = ref(false)
const calendarLoading = ref(false)
const calendarError = ref('')
const calendarDates = ref(new Set())
let requestVersion = 0
let calendarVersion = 0
let ready = false
const types = computed(() => appStateStore.appState?.[0]?.excursionTypes ?? [])
const directions = computed(() => types.value.find(item => item.type === draft.type)?.direction ?? [])
const places = computed(() => directions.value.find(item => item.directionType === draft.directionType)?.directionPlace ?? [])
const hasFilters = computed(() => Object.entries(applied.value).some(([key, value]) => key === 'withTimes' ? value !== 'все' : Boolean(value)))
const city = computed(() => locationsStore.location?.shortName || locationsStore.location?.name || 'Любой город')
const summary = computed(() => {
  const f = applied.value
  const parts = [f.query]
  if (locationsStore.location?._id) parts.push(city.value)
  if (f.withTimes !== 'все') parts.push(f.withTimes === 'с датами' ? 'С датами' : 'Для заказа')
  if (f.start) parts.push(`с ${dayjs(f.start).format('DD.MM.YYYY')}`)
  if (f.end) parts.push(`по ${dayjs(f.end).format('DD.MM.YYYY')}`)
  parts.push(f.type, f.directionType, f.directionPlace)
  if (f.minAge !== '') parts.push(`Возраст: ${f.minAge} лет`)
  if (f.havePrices) parts.push('Бесплатные')
  return parts.filter(Boolean).join(', ') || 'Куда, когда?'
})
const validation = computed(() => {
  if (draft.start && draft.end && draft.start > draft.end) return 'Дата окончания должна быть не раньше даты начала.'
  if (draft.minAge !== '' && (!Number.isInteger(Number(draft.minAge)) || Number(draft.minAge) < 0 || Number(draft.minAge) > 120)) return 'Укажите возраст от 0 до 120 лет.'
  return ''
})
function payload(values) {
  return { ...values, query: values.query.trim(), start: values.start ? `${values.start}T12:00:00.000Z` : '', end: values.end ? `${values.end}T12:00:00.000Z` : '' }
}
async function find(values, close = false) {
  const version = ++requestVersion
  loading.value = true
  error.value = ''
  try {
    const response = await ExcursionService.getAll(locationsStore.location?._id || '', 1, payload(values))
    if (version !== requestVersion) return
    excursionStore.excursions = response.data
    applied.value = { ...values, query: values.query.trim() }
    Object.assign(excursionStore.excursionFilter, payload(applied.value))
    localStorage.setItem('excurtionsFilterForm', JSON.stringify(applied.value))
    if ('search' in route.query && route.query.search !== applied.value.query) {
      const query = { ...route.query }
      if (applied.value.query) query.search = applied.value.query
      else delete query.search
      router.replace({ query, hash: route.hash })
    }
    if (close) open.value = false
  } catch {
    if (version === requestVersion) error.value = 'Не удалось загрузить экскурсии. Попробуйте ещё раз.'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}
function apply() {
  if (!loading.value && !validation.value) find({ ...draft }, true)
}
function reset() {
  if (loading.value) return
  Object.assign(draft, defaults())
  find(defaults())
}
function changeType() {
  draft.directionType = ''
  draft.directionPlace = ''
}
function changeDirection() { draft.directionPlace = '' }
watch(open, value => {
  if (!value) return
  Object.assign(draft, applied.value)
  error.value = ''
})
watch(() => draft.withTimes, value => {
  if (value !== 'с датами') { draft.start = ''; draft.end = '' }
})
watch([() => draft.start, () => draft.end], ([start, end]) => {
  if (start || end) draft.withTimes = 'с датами'
})
function dateKey(value) { return dayjs(value).format('YYYY-MM-DD') }
function marked(value) { return calendarDates.value.has(dateKey(value)) }
async function loadCalendarDates() {
  const version = ++calendarVersion
  calendarLoaded.value = false
  calendarLoading.value = true
  calendarError.value = ''
  calendarDates.value = new Set()
  try {
    const values = calendarOpen.value ? applied.value : draft
    const filters = payload({ ...values, start: '', end: '', withTimes: 'с датами' })
    const locationId = locationsStore.location?._id || ''
    const key = JSON.stringify([locationId, filters])
    if (calendarCache.has(key)) { calendarDates.value = calendarCache.get(key); calendarLoaded.value = true; return }
    const dates = new Set()
    let cursor = 1
    let batch
    do {
      const response = await ExcursionService.getAll(locationId, cursor++, filters)
      if (version !== calendarVersion) return
      batch = response.data
      for (const excursion of batch) {
      for (const item of excursion.dates ?? []) {
        const d = item.date
        if (!d || !Number.isInteger(d.year) || !Number.isInteger(d.month) || !Number.isInteger(d.day)) continue
        const date = dayjs(new Date(d.year, d.month, d.day))
        if (!date.isBefore(dayjs().startOf('day'))) dates.add(dateKey(date))
      }
      }
    } while (batch.length === 1000)
    calendarCache.set(key, dates)
    calendarDates.value = dates
    calendarLoaded.value = true
  } catch {
    if (version === calendarVersion) calendarError.value = 'Не удалось загрузить даты экскурсий.'
  } finally {
    if (version === calendarVersion) calendarLoading.value = false
  }
}
function openQuickCalendar() {
  calendarDate.value = applied.value.start ? dayjs(applied.value.start) : dayjs()
  calendarOpen.value = true
  loadCalendarDates()
}
async function selectQuickDate(date) {
  if (loading.value) return
  const selected = dateKey(date)
  const values = { ...applied.value, withTimes: 'с датами', start: selected, end: selected }
  await find(values)
  if (!error.value) calendarOpen.value = false
}
watch(() => locationsStore.location?._id, () => {
  if (!ready) return
  find(applied.value)
  if (datePickerOpen.value || calendarOpen.value) loadCalendarDates()
})
watch(() => [draft.query, draft.type, draft.directionType, draft.directionPlace, draft.minAge, draft.havePrices], () => {
  if (datePickerOpen.value) loadCalendarDates()
})
function calendarVisibility(value) {
  datePickerOpen.value = value
  if (value) loadCalendarDates()
}
watch(() => props.search ?? route.query.search, value => {
  if (!ready) return
  const query = typeof value === 'string' ? value : ''
  if (query === applied.value.query) return
  const values = { ...applied.value, query }
  Object.assign(draft, values)
  find(values)
})
onMounted(async () => {
  let stored = {}
  try { stored = JSON.parse(localStorage.getItem('excurtionsFilterForm') || '{}') || {} } catch { /* Ignore invalid saved filters. */ }
  const values = defaults()
  for (const key of Object.keys(values)) {
    if (!(key in stored)) continue
    if (key === 'havePrices') values[key] = stored[key] === true
    else if (typeof stored[key] === 'string' || (key === 'minAge' && typeof stored[key] === 'number')) values[key] = String(stored[key])
  }
  for (const key of ['start', 'end']) values[key] = values[key] && dayjs(values[key]).isValid() ? dateKey(values[key]) : ''
  if (!['все', 'с датами', 'для заказа'].includes(values.withTimes)) values.withTimes = 'все'
  if (values.withTimes !== 'с датами') { values.start = ''; values.end = '' }
  values.query = props.search ?? (typeof route.query.search === 'string' ? route.query.search : values.query)
  Object.assign(draft, values)
  applied.value = { ...values }
  ready = true
  find(values)
  await appStateStore.refreshState()
})
</script>

<template>
  <CatalogFilterDialog v-model:open="open" title="Поиск экскурсии" :summary="summary" apply-label="Показать экскурсии" :has-filters="hasFilters" :loading="loading" @apply="apply" @reset="reset">
    <template #launcher-extra>
      <button type="button" class="quick-calendar" aria-label="Календарь экскурсий" aria-haspopup="dialog" @click="openQuickCalendar"><MdiIcon name="calendar-range-outline" /></button>
    </template>
    <div class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-type">Вид экскурсии</label>
      <a-select id="excursion-type" v-model:value="draft.type" @change="changeType"><a-select-option value="">Все виды</a-select-option><a-select-option v-for="item in types" :key="item.type" :value="item.type">{{ item.type }}</a-select-option></a-select>
    </div>
    <div v-if="draft.withTimes !== 'для заказа'" class="catalog-filter-field">
      <span class="catalog-filter-label">Даты экскурсии</span>
      <div class="date-range">
        <div v-for="(label, key) in { start: 'С какой даты', end: 'По какую дату' }" :key="key">
          <a-date-picker :id="`excursion-${key}`" v-model:value="draft[key]" :locale="ruLocale" value-format="YYYY-MM-DD" format="DD.MM.YYYY" :placeholder="label" :aria-label="label" popup-class-name="excursion-date-popup" @open-change="calendarVisibility">
            <template #dateRender="{ current }"><div class="ant-picker-cell-inner excursion-day" :class="{ 'excursion-day-marked': marked(current) }" :title="marked(current) ? 'Есть экскурсии' : undefined">{{ current.date() }}<span v-if="marked(current)" aria-hidden="true">•</span></div></template>
          </a-date-picker>
        </div>
      </div>
      <p class="hint" aria-live="polite">{{ calendarLoading ? 'Загружаем даты…' : calendarError || (!calendarLoaded ? 'В календаре отмечены дни с экскурсиями.' : calendarDates.size ? 'Точкой отмечены дни с экскурсиями по выбранным условиям.' : 'По выбранным условиям предстоящих дат нет.') }}</p>
      <button v-if="calendarError" class="retry" type="button" @click="loadCalendarDates">Повторить загрузку дат</button>
    </div>
    <div class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-query">Название или описание</label>
      <a-input class="catalog-filter-control" id="excursion-query" v-model:value="draft.query" placeholder="Что хотите увидеть?" allow-clear />
    </div>
    <div class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-city">Город экскурсии</label>
      <button id="excursion-city" type="button" class="city-button" @click="locationsStore.selectLocationDialog = true"><MdiIcon name="map-marker-outline" /><span>{{ city }}</span><MdiIcon name="chevron-right" /></button>
    </div>
    <div class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-mode">Когда пойти</label>
      <a-select id="excursion-mode" v-model:value="draft.withTimes"><a-select-option value="все">Все экскурсии</a-select-option><a-select-option value="с датами">С датами проведения</a-select-option><a-select-option value="для заказа">Для заказа</a-select-option></a-select>
    </div>
    <div v-if="draft.type" class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-direction">Направление</label>
      <a-select id="excursion-direction" v-model:value="draft.directionType" @change="changeDirection"><a-select-option value="">Все направления</a-select-option><a-select-option v-for="item in directions" :key="item.directionType" :value="item.directionType">{{ item.directionType }}</a-select-option></a-select>
    </div>
    <div v-if="draft.directionType" class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-place">Место</label>
      <a-select id="excursion-place" v-model:value="draft.directionPlace"><a-select-option value="">Все места</a-select-option><a-select-option v-for="place in places" :key="place" :value="place">{{ place }}</a-select-option></a-select>
    </div>
    <div class="catalog-filter-field">
      <label class="catalog-filter-label" for="excursion-age">Возраст участника</label>
      <a-input class="catalog-filter-control" id="excursion-age" v-model:value="draft.minAge" type="number" min="0" max="120" step="1" placeholder="Например, 7" aria-describedby="excursion-age-hint" />
      <p id="excursion-age-hint" class="hint">Для детей укажите возраст ребёнка — покажем подходящие экскурсии.</p>
    </div>
    <a-checkbox v-model:checked="draft.havePrices">Только бесплатные</a-checkbox>
    <p v-if="validation || error" class="error" role="alert">{{ validation || error }}</p>
    <p v-if="loading" class="hint" role="status">Ищем экскурсии…</p>
  </CatalogFilterDialog>
  <p v-if="loading && !open && !calendarOpen" class="hint catalog-error" role="status">Ищем экскурсии…</p>
  <p v-if="error && !open && !calendarOpen" class="error catalog-error" role="alert">{{ error }} <button type="button" class="retry" @click="find(applied)">Повторить</button></p>
  <a-modal v-model:open="calendarOpen" title="Календарь экскурсий" :width="400" :footer="null" wrap-class-name="excursion-calendar-modal">
    <p class="hint" aria-live="polite">{{ calendarLoading ? 'Загружаем даты…' : calendarError || (calendarDates.size ? 'Точкой отмечены дни с экскурсиями. Выберите день, чтобы показать экскурсии.' : 'По выбранным условиям предстоящих дат нет.') }}</p>
    <button v-if="calendarError" type="button" class="retry" @click="loadCalendarDates">Повторить</button>
    <a-calendar :locale="ruLocale" v-model:value="calendarDate" :fullscreen="false" @select="(date, info) => info.source === 'date' && selectQuickDate(date)">
      <template #dateFullCellRender="{ current }"><div class="quick-day" :class="{ 'quick-day-marked': marked(current) }" :title="marked(current) ? 'Есть экскурсии' : undefined">{{ current.date() }}<span v-if="marked(current)" aria-hidden="true">•</span></div></template>
    </a-calendar>
    <p v-if="loading" class="hint" role="status">Ищем экскурсии…</p><p v-if="error" class="error" role="alert">{{ error }}</p>
  </a-modal>
</template>

<style scoped>
.quick-calendar { display: flex; align-items: center; justify-content: center; flex-shrink: 0; min-width: 40px; min-height: 40px; border: 0; background: transparent; color: white; font-size: 24px; cursor: pointer; }
.city-button { display: flex; gap: 8px; align-items: center; min-height: 44px; width: 100%; padding: 8px 12px; background: white; border: 1px solid #d9d9d9; border-radius: 8px; font: inherit; text-align: left; color: #263c46; cursor: pointer; }
.city-button span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.date-range { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.date-range :deep(.ant-picker) { width: 100%; }
.date-label { display: block; margin-bottom: 6px; color: #52636b; font-size: 13px; }
.hint, .error { margin: 8px 0 0; font-size: 13px; line-height: 1.5; }
.hint { color: #65757c; }.error { color: #b42318; }.catalog-error { text-align: center; }
.retry { border: 0; background: transparent; color: #227597; text-decoration: underline; padding: 4px; cursor: pointer; font: inherit; }
button:focus-visible { outline: 2px solid #227597; outline-offset: 2px; }
.quick-day { position: relative; height: 28px; line-height: 24px; border-radius: 6px; }
.quick-day-marked { background: #e1f2f5; color: #17627d; font-weight: 700; }
.quick-day span { position: absolute; left: 0; right: 0; bottom: -8px; font-size: 15px; }
@media (max-width: 420px) { .date-range { grid-template-columns: minmax(0, 1fr); } }
:global(.excursion-date-popup .excursion-day) { position: relative; border-radius: 6px; }
:global(.excursion-date-popup .excursion-day-marked) { background: #e1f2f5; color: #17627d; font-weight: 700; }
:global(.excursion-date-popup .excursion-day span) { position: absolute; bottom: -8px; left: 0; right: 0; font-size: 15px; }
:global(.excursion-date-popup .ant-picker-cell-selected .excursion-day-marked) { background: #227597; color: white; }
:global(.excursion-date-popup) { max-width: calc(100vw - 16px); }
:global(.excursion-calendar-modal .ant-modal) { max-width: calc(100vw - 24px); }
:global(.excursion-calendar-modal .ant-modal-content) { padding: 20px 16px; }
</style>
