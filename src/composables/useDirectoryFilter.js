import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLocations } from '../stores/locations'
import { suggestAddress } from '../service/dadataService'

const emptyLocation = () => ({ name: '', shortName: '', type: 'Point', coordinates: [] })
const clone = value => JSON.parse(JSON.stringify(value))
export function useDirectoryFilter(store, emit, event, withType = false) {
  const route = useRoute()
  const router = useRouter()
  const locations = useLocations()
  const open = ref(false)
  const possibleLocations = ref([])
  const locationSearch = ref('')
  const locationError = ref('')
  const suggestionsLoading = ref(false)
  let timer, version = 0
  if (!store.filter.location?.name && locations.location?.name) {
    store.filter.location = clone(locations.location)
    store.filter.locationRadius = 50
  }
  function readQuery() {
    if (Object.hasOwn(route.query, 'search')) store.filter.search = String(route.query.search || '')
    if (withType && Object.hasOwn(route.query, 'type')) store.filter.type = ['пешком', 'на велосипеде', 'на автомобиле'].includes(route.query.type) ? route.query.type : ''
  }
  readQuery()
  const draft = ref(clone(store.filter))
  watch(open, value => {
    if (value) {
      draft.value = clone(store.filter)
      locationSearch.value = draft.value.location?.name || ''
      possibleLocations.value = []
      locationError.value = ''
    } else { clearTimeout(timer); version++; suggestionsLoading.value = false }
  })
  watch(() => [route.query.search, route.query.type], () => {
    const before = JSON.stringify(store.filter)
    store.filter.search = String(route.query.search || '')
    if (withType) store.filter.type = ''
    readQuery()
    if (before !== JSON.stringify(store.filter)) emit(event)
  })
  const summary = computed(() => {
    const f = store.filter
    return [f.search, f.location?.shortName && `${f.location.shortName}${f.locationRadius ? ` + ${f.locationRadius} км` : ''}`, withType && f.type].filter(Boolean).join(', ')
  })
  function syncQuery() {
    const query = { ...route.query }
    if (store.filter.search) query.search = store.filter.search
    else delete query.search
    if (withType) {
      if (store.filter.type) query.type = store.filter.type
      else delete query.type
    }
    router.replace({ query, hash: route.hash })
  }
  function apply() {
    draft.value.search = draft.value.search?.trim() || ''
    if (!draft.value.location?.coordinates?.length) draft.value.locationRadius = 0
    Object.assign(store.filter, clone(draft.value))
    syncQuery()
    open.value = false
    emit(event)
  }
  function reset() {
    Object.assign(store.filter, { search: '', location: emptyLocation(), locationRadius: 0, ...(withType ? { type: '' } : {}) })
    draft.value = clone(store.filter)
    locationSearch.value = ''
    syncQuery()
    emit(event)
  }
  function selectLocation(value) {
    const option = possibleLocations.value.find(item => item.value === value)
    if (option) { draft.value.location = clone(option.location); draft.value.locationRadius = 50; locationError.value = '' }
  }
  watch(locationSearch, value => {
    clearTimeout(timer)
    const request = ++version
    possibleLocations.value = []
    suggestionsLoading.value = false
    locationError.value = ''
    if (value !== draft.value.location?.name) { draft.value.location = emptyLocation(); draft.value.locationRadius = 0 }
    if (!open.value || value.trim().length < 3 || value === draft.value.location?.name) return
    suggestionsLoading.value = true
    timer = setTimeout(async () => {
      try {
        const suggestions = await suggestAddress(value, { toBound: 'settlement' })
        if (request !== version) return
        possibleLocations.value = suggestions.filter(s => s.data.geo_lon && s.data.geo_lat).map(s => ({ value: s.value, location: { name: s.value, shortName: s.data.settlement || s.data.city || s.value, type: 'Point', coordinates: [Number(s.data.geo_lon), Number(s.data.geo_lat)] } }))
        if (!possibleLocations.value.length) locationError.value = 'Адрес не найден. Уточните запрос.'
      } catch { if (request === version) locationError.value = 'Не удалось загрузить адреса. Попробуйте ещё раз.' }
      finally { if (request === version) suggestionsLoading.value = false }
    }, 300)
  })
  onBeforeUnmount(() => { clearTimeout(timer); version++ })
  return { open, draft, summary, locationSearch, possibleLocations, locationError, suggestionsLoading, apply, reset, selectLocation }
}
