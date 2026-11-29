<script setup>
import { ref, onMounted, onBeforeUnmount, watch, computed } from "vue"
import { useTrips } from "../../stores/trips.js"
import { useAppState } from "../../stores/appState"
import { useLocations } from "../../stores/locations.js"
import TripService from "../../service/TripService.js"
import TripCalendarLegend from "../TripCalendarLegend.vue"
import { useTripCalendar } from "../../composables/useTripCalendar.js"
import dayjs from "dayjs"
import ruLocale from "ant-design-vue/es/date-picker/locale/ru_RU"
import "dayjs/locale/ru"
dayjs.locale("ru")

const props = defineProps({ search: String })
const tripStore = useTrips()
const appStore = useAppState()
const locationStore = useLocations()
const tripRegion = ref("")
const type = ref("")
const locationRadius = ref(0)
const startDate = ref("")
const endDate = ref("")
const querySuggestionsVisible = ref(false)
const foundTrips = ref([])
const suggestionsLoading = ref(false)
const suggestionsSearched = ref(false)
const suggestionsError = ref("")
const applyError = ref("")
const applied = ref({ tripRegion: "", type: "", locationRadius: 0, startDate: "", endDate: "" })
let suggestionTimer
let suggestionVersion = 0

const calendarFilters = computed(() => ({
  lon: locationStore.location?.coordinates?.[0] ?? "",
  lat: locationStore.location?.coordinates?.[1] ?? "",
  location: locationStore.location?.name ?? null,
  query: tripRegion.value.trim(), type: type.value, radius: locationRadius.value,
}))
const { state: calendarState, marked: calendarMarked, hasMarks: calendarHasMarks, openCalendar, retry: retryCalendar } = useTripCalendar({ filters: calendarFilters, startDate, endDate })

const suggestedRegions = computed(() => {
  const query = tripRegion.value.trim().toLocaleLowerCase()
  if (query.length < 3) return []
  return appStore.appState?.[0]?.tripRegions?.filter(region =>
    region.toLocaleLowerCase().includes(query)) ?? []
})
const hasFilters = computed(() => Boolean(applied.value.tripRegion || applied.value.type || applied.value.startDate || applied.value.endDate || (locationStore.location?._id && applied.value.locationRadius > 0)))
const singleDate = computed(() => Boolean(startDate.value) !== Boolean(endDate.value))
const dateError = computed(() => {
  if (startDate.value && endDate.value && startDate.value > endDate.value) return "Дата окончания должна быть не раньше даты начала."
  return ""
})
const buttonTitle = computed(() => {
  const filter = applied.value
  const parts = []
  if (filter.tripRegion) parts.push(filter.tripRegion)
  if (locationStore.location?._id) parts.push(`${locationStore.location.shortName} + ${filter.locationRadius} км`)
  if (filter.startDate && filter.endDate) parts.push(`${dayjs(filter.startDate).format("DD.MM.YYYY")} — ${dayjs(filter.endDate).format("DD.MM.YYYY")}`)
  else if (filter.startDate || filter.endDate) parts.push(`С ${dayjs(filter.startDate || filter.endDate).format("DD.MM.YYYY")}`)
  if (filter.type) parts.push(filter.type)
  return parts.join(", ") || "Куда, откуда, когда?"
})

function draftValues() {
  return { tripRegion: tripRegion.value.trim(), type: type.value, locationRadius: locationRadius.value,
    startDate: startDate.value || endDate.value, endDate: startDate.value && endDate.value ? endDate.value : "" }
}
function openSearch() {
  tripRegion.value = applied.value.tripRegion
  type.value = applied.value.type
  locationRadius.value = applied.value.locationRadius
  startDate.value = applied.value.startDate
  endDate.value = applied.value.endDate
  applyError.value = ""
  querySuggestionsVisible.value = true
}

function selectedDates(filter = draftValues()) {
  return {
    start: filter.startDate ? dayjs(filter.startDate).startOf("day").valueOf() : "",
    end: filter.endDate ? dayjs(filter.endDate).endOf("day").valueOf() : "",
  }
}

async function loadSuggestions(version) {
  suggestionsLoading.value = true
  suggestionsError.value = ""
  try {
    const location = locationStore.location
    const dates = selectedDates()
    const response = await TripService.fetchTripsByCalendarDays(1, location?.coordinates?.[0] ?? "", location?.coordinates?.[1] ?? "",
      tripRegion.value.trim(), dates.start, dates.end, type.value, tripRegion.value.trim(), locationRadius.value, location?.name ?? null)
    if (version !== suggestionVersion) return
    foundTrips.value = response.data
    suggestionsSearched.value = true
  } catch {
    if (version !== suggestionVersion) return
    suggestionsError.value = "Не удалось загрузить подсказки. Попробуйте ещё раз."
  } finally {
    if (version === suggestionVersion) suggestionsLoading.value = false
  }
}

function scheduleSuggestions() {
  clearTimeout(suggestionTimer)
  const version = ++suggestionVersion
  foundTrips.value = []
  suggestionsSearched.value = false
  suggestionsLoading.value = false
  suggestionsError.value = ""
  if (!querySuggestionsVisible.value || tripRegion.value.trim().length < 3 || dateError.value) return
  suggestionsLoading.value = true
  suggestionTimer = setTimeout(() => loadSuggestions(version), 300)
}

function selectRegion(region) {
  tripRegion.value = region
}

async function find(closeOnSuccess = true) {
  if (dateError.value || tripStore.isFetching) return
  applyError.value = ""
  const dates = selectedDates()
  const requested = draftValues()
  const query = requested.tripRegion
  Object.assign(tripStore.tripFilter, { query, tripRegion: query, type: type.value, locationRadius: locationRadius.value, ...dates })
  const previousTrips = [...tripStore.trips]
  const previousCursor = tripStore.cursor
  const previousSearchCursor = tripStore.searchCursor
  tripStore.searchCursor = 1
  tripStore.cursor = 1
  tripStore.trips = []
  const success = await tripStore.fetchTrips()
  if (!success) {
    tripStore.trips = previousTrips
    tripStore.cursor = previousCursor
    tripStore.searchCursor = previousSearchCursor
    Object.assign(tripStore.tripFilter, { query: applied.value.tripRegion, tripRegion: applied.value.tripRegion, type: applied.value.type, locationRadius: applied.value.locationRadius,
      ...selectedDates(applied.value) })
    applyError.value = "Не удалось загрузить туры. Попробуйте ещё раз."
    return
  }
  applied.value = requested
  startDate.value = requested.startDate
  endDate.value = requested.endDate
  localStorage.setItem("TripQuery", query)
  localStorage.setItem("TripRegion", query)
  localStorage.setItem("TripType", requested.type)
  localStorage.setItem("LocationRadius", String(requested.locationRadius))
  localStorage.setItem("TripTimeStart", dates.start ? new Date(dates.start).toString() : "")
  localStorage.setItem("TripTimeEnd", dates.end ? new Date(dates.end).toString() : "")
  if (closeOnSuccess) querySuggestionsVisible.value = false
}

function resetForm() {
  tripRegion.value = ""
  type.value = ""
  startDate.value = ""
  endDate.value = ""
  locationRadius.value = 0
  applyError.value = ""
  find(false)
}

watch([tripRegion, type, startDate, endDate, locationRadius, () => locationStore.location, querySuggestionsVisible], scheduleSuggestions)
onBeforeUnmount(() => {
  clearTimeout(suggestionTimer)
  suggestionVersion++
})
onMounted(() => {
  tripRegion.value = props.search ?? localStorage.getItem("TripRegion") ?? localStorage.getItem("TripQuery") ?? ""
  type.value = localStorage.getItem("TripType") ?? ""
  locationRadius.value = Number(localStorage.getItem("LocationRadius")) || 0
  const start = dayjs(localStorage.getItem("TripTimeStart"))
  const end = dayjs(localStorage.getItem("TripTimeEnd"))
  startDate.value = start.isValid() ? start.format("YYYY-MM-DD") : end.isValid() ? end.format("YYYY-MM-DD") : ""
  endDate.value = start.isValid() && end.isValid() ? end.format("YYYY-MM-DD") : ""
  applied.value = draftValues()
  Object.assign(tripStore.tripFilter, { query: tripRegion.value, tripRegion: tripRegion.value, type: type.value, locationRadius: locationRadius.value, ...selectedDates() })
  if (tripRegion.value || type.value || startDate.value) find(false)
})
</script>

<template>
  <a-row type="flex" justify="center" class="section_bg">
    <a-col :xs="22" :md="20" :xl="18">
      <a-row justify="center">
        <a-col :xs="24" :lg="12" :md="16" class="pa-16">
          <div class="filter-launcher">
            <button class="filter-button" type="button" aria-haspopup="dialog" @click="openSearch">
              <MdiIcon name="magnify" size="22px" />
              <span>{{ buttonTitle }}</span>
            </button>
            <a-button v-if="hasFilters" type="primary" shape="circle" aria-label="Сбросить фильтры" :disabled="tripStore.isFetching" @click="resetForm">
              <MdiIcon name="close" />
            </a-button>
          </div>
        </a-col>
      </a-row>

      <a-modal v-model:open="querySuggestionsVisible" title="Поиск тура" :width="560" wrap-class-name="trip-search-modal">
        <form id="trip-search-form" class="trip-search-form" @submit.prevent="find()">
          <section class="filter-group">
            <label for="trip-destination" class="field-label">Направление</label>
            <a-input id="trip-destination" v-model:value="tripRegion" placeholder="Регион или название тура" allow-clear autocomplete="off" size="large">
              <template #prefix><MdiIcon name="magnify" class="field-icon" /></template>
            </a-input>
            <div v-if="suggestedRegions.length" class="suggestions-container" aria-label="Подсказки направлений">
              <button v-for="region in suggestedRegions" :key="region" type="button" class="region-option" @click="selectRegion(region)">
                <MdiIcon name="map-marker-outline" /><span>{{ region }}</span><MdiIcon name="chevron-right" />
              </button>
            </div>
          </section>

          <section class="filter-group">
            <label class="field-label" for="trip-start-city">Город начала тура</label>
            <button id="trip-start-city" type="button" class="city-button" @click="locationStore.selectLocationDialog = true">
              <MdiIcon name="map-marker-outline" class="field-icon" />
              <span class="city-name">{{ locationStore.location?._id ? locationStore.location.shortName : 'Любой город' }}</span>
              <span class="city-action">Выбрать<MdiIcon name="chevron-right" /></span>
            </button>
            <div v-if="locationStore.location?._id" class="radius-control">
              <label for="trip-radius">Радиус поиска <strong>{{ locationRadius }} км</strong></label>
              <a-slider id="trip-radius" v-model:value="locationRadius" :step="100" :min="0" :max="1800" :tip-formatter="value => `${value} км`" />
            </div>
          </section>

          <section class="filter-group">
            <h3 class="field-label"><MdiIcon name="calendar-range-outline" class="field-icon" />Даты поездки</h3>
            <div class="date-range">
              <a-date-picker id="trip-start-date" v-model:value="startDate" class="date-picker" size="large"
                :locale="ruLocale" format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="С какой даты"
                popup-class-name="trip-date-popup" aria-label="Начало периода" :status="dateError ? 'error' : undefined"
                :aria-describedby="dateError ? 'trip-date-error' : (!startDate || !endDate) ? 'trip-date-hint' : undefined" @open-change="openCalendar('start', $event)">
                <template #dateRender="{ current }">
                  <div class="ant-picker-cell-inner trip-calendar-day" :class="{ 'trip-calendar-day-marked': calendarMarked(current, 'start') }"
                    :aria-label="current.format('DD.MM.YYYY') + (calendarMarked(current, 'start') ? ', день выезда тура' : '')"
                    :title="calendarMarked(current, 'start') ? 'Выезд тура' : undefined">
                    {{ current.date() }}<span v-if="calendarMarked(current, 'start')" class="trip-calendar-day-symbol" aria-hidden="true"></span>
                  </div>
                </template>
                <template #renderExtraFooter><TripCalendarLegend :state="calendarState" kind="start" :has-marks="calendarHasMarks" @retry="retryCalendar" /></template>
              </a-date-picker>
              <a-date-picker id="trip-end-date" v-model:value="endDate" class="date-picker" size="large"
                :locale="ruLocale" format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="По какую дату"
                popup-class-name="trip-date-popup" aria-label="Конец периода" :status="dateError ? 'error' : undefined"
                :aria-describedby="dateError ? 'trip-date-error' : (!startDate || !endDate) ? 'trip-date-hint' : undefined" @open-change="openCalendar('end', $event)">
                <template #dateRender="{ current }">
                  <div class="ant-picker-cell-inner trip-calendar-day" :class="{ 'trip-calendar-day-marked': calendarMarked(current, 'end') }"
                    :aria-label="current.format('DD.MM.YYYY') + (calendarMarked(current, 'end') ? ', день завершения тура' : '')"
                    :title="calendarMarked(current, 'end') ? 'Завершение тура' : undefined">
                    {{ current.date() }}<span v-if="calendarMarked(current, 'end')" class="trip-calendar-day-symbol" aria-hidden="true"></span>
                  </div>
                </template>
                <template #renderExtraFooter><TripCalendarLegend :state="calendarState" kind="end" :has-marks="calendarHasMarks" @retry="retryCalendar" /></template>
              </a-date-picker>
            </div>
            <p v-if="dateError" id="trip-date-error" class="field-error" role="alert">{{ dateError }}</p>
            <p v-else-if="!startDate || !endDate" id="trip-date-hint" class="field-hint">{{ singleDate ? `Покажем туры с ${dayjs(startDate || endDate).format("DD.MM.YYYY")} и позже` : "Дата окончания необязательна." }}</p>
          </section>

          <section class="filter-group">
            <label id="trip-type-label" for="trip-type" class="field-label">Вид тура</label>
            <a-select id="trip-type" v-model:value="type" size="large" class="type-select" aria-labelledby="trip-type-label">
              <a-select-option value="">Все виды</a-select-option>
              <a-select-option v-for="tripType in appStore.appState?.[0]?.tripType ?? []" :key="tripType" :value="tripType">{{ tripType }}</a-select-option>
            </a-select>
          </section>

          <section v-if="tripRegion.trim().length >= 3" class="trip-suggestions" aria-live="polite" :aria-busy="suggestionsLoading">
            <h3 class="field-label">Туры по вашему запросу</h3>
            <p v-if="suggestionsLoading" class="field-hint">Ищем туры…</p>
            <p v-else-if="suggestionsError" class="field-error">{{ suggestionsError }}</p>
            <div v-else-if="foundTrips.length" class="trips-container">
              <router-link v-for="trip in foundTrips" :key="trip._id" class="trip-name" :to="trip.slug ? `/trip/${trip.slug}` : `/trip?_id=${trip._id}`">{{ trip.name }}<MdiIcon name="chevron-right" /></router-link>
            </div>
            <p v-else-if="suggestionsSearched" class="field-hint">Туры не найдены. Попробуйте другое направление или измените фильтры.</p>
          </section>
          <p v-if="applyError" class="field-error" role="alert">{{ applyError }}</p>
        </form>
        <template #footer>
          <div class="filter-footer">
            <a-button class="reset-button" :disabled="tripStore.isFetching" @click="resetForm">Сбросить</a-button>
            <a-button type="primary" html-type="submit" form="trip-search-form" class="apply-button" :loading="tripStore.isFetching" :disabled="Boolean(dateError)">Показать туры</a-button>
          </div>
        </template>
      </a-modal>
    </a-col>
  </a-row>
</template>

<style lang="scss" scoped>
.filter-launcher { display: flex; align-items: center; gap: 8px; padding: 10px; background: #239fca; border-radius: 12px; }
.filter-button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border: 0; border-radius: 8px; background: white; color: #36464f; text-align: left; font: inherit; cursor: pointer; }
.filter-button span { min-width: 0; overflow-wrap: anywhere; }
.trip-search-form { display: grid; gap: 20px; padding: 2px 0; }
.trip-search-form :deep(.ant-input-affix-wrapper), .trip-search-form :deep(.ant-select-selector), .trip-search-form :deep(.ant-picker) { min-height: 44px; border-radius: 8px; }
.trip-search-form :deep(.ant-select-selection-item) { line-height: 42px; }
.filter-group { min-width: 0; }
.field-label { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; color: #263c46; font-size: 15px; font-weight: 600; line-height: 1.4; }
.field-icon { color: #227597; flex-shrink: 0; }
.city-button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 8px 12px; background: white; border: 1px solid #d9d9d9; border-radius: 8px; color: #263c46; font: inherit; text-align: left; cursor: pointer; }
.city-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.city-action { flex-shrink: 0; display: flex; align-items: center; gap: 3px; margin-left: auto; color: #227597; font-size: 13px; }
.radius-control { margin-top: 14px; font-size: 13px; color: #52636b; }
.radius-control label { display: flex; justify-content: space-between; }
.date-range { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.date-picker { min-width: 0; width: 100%; }
.date-picker :deep(input) { min-width: 0; font-size: 16px; }
.field-hint, .field-error { margin: 8px 0 0; font-size: 13px; line-height: 1.5; }
.field-hint { color: #65757c; }
.field-error { color: #b42318; }
.type-select { width: 100%; }
.suggestions-container { max-height: 160px; margin-top: 8px; overflow-y: auto; }
.region-option { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 8px; border: 0; border-radius: 6px; background: #f5fafc; color: #227597; text-align: left; font: inherit; cursor: pointer; }
.region-option + .region-option { margin-top: 4px; }
.region-option span { flex: 1; }
.region-option:hover { background: #e8f4f9; }
.trip-suggestions { border-top: 1px solid #e7edf0; padding-top: 20px; }
.trips-container { max-height: 160px; overflow-y: auto; }
.trip-name { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; color: #227597; line-height: 1.4; }
.filter-footer { display: flex; justify-content: space-between; gap: 12px; padding-top: 8px; }
.filter-footer :deep(.ant-btn) { min-width: 0; min-height: 42px; margin-inline-start: 0; padding-inline: 14px; border-radius: 18px; font-size: 14px; text-transform: none; }
.apply-button { min-width: 170px; }
button:focus-visible, a:focus-visible { outline: 2px solid #227597; outline-offset: 3px; }
@media (max-width: 420px) {
  .date-range { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .trip-search-form { gap: 16px; }
  .filter-footer { gap: 8px; padding-top: 0; }
  .apply-button { min-width: 0; flex: 1; }
}

:global(.trip-search-modal .ant-modal) { top: 16px; max-width: calc(100vw - 24px); padding-bottom: 16px; }
:global(.trip-search-modal .ant-modal-content) { display: flex; flex-direction: column; max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); }
:global(.trip-search-modal .ant-modal-header), :global(.trip-search-modal .ant-modal-footer) { flex-shrink: 0; }
:global(.trip-search-modal .ant-modal-body) { min-height: 0; overflow-y: auto; }
:global(.trip-date-popup .trip-calendar-day) { position: relative; border-radius: 7px; }
:global(.trip-date-popup .trip-calendar-day-marked) { background: #e1f2f5; color: #17627d; font-weight: 700; }
:global(.trip-date-popup .trip-calendar-day-symbol) { position: absolute; left: calc(50% - 2px); bottom: 1px; width: 4px; height: 4px; border-radius: 50%; background: #17627d; }
:global(.trip-date-popup .ant-picker-cell-selected .trip-calendar-day-marked) { background: #227597; color: white; }
:global(.trip-date-popup .ant-picker-cell-selected .trip-calendar-day-symbol) { background: white; }
:global(.trip-date-popup) { max-width: calc(100vw - 16px); }
@media (max-width: 420px) {
  :global(.trip-search-modal .ant-modal-content) { padding: 20px 16px 16px; }
  :global(.trip-search-modal .ant-modal-header) { margin-bottom: 16px; }
  :global(.trip-search-modal .ant-modal-footer) { margin-top: 16px; }
}
</style>
