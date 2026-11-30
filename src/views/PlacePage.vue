<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import BackButtonAdaptive from '../components/BackButtonAdaptive.vue'
import TripGallery from '../components/trip/TripGallery.vue'
import PlaceService from '../service/PlaceService'
import { publicRichText } from '../utils/publicRichText'

const route = useRoute()
const place = ref(null)
const loading = ref(true)
const loadError = ref('')
let request = 0
const id = computed(() => typeof route.query._id === 'string' ? route.query._id : '')
const backRoute = computed(() => ({ name: 'Places', hash: id.value ? `#${id.value}` : '' }))
const hasHistory = computed(() => window.history.length > 1)
const coordinates = computed(() => {
  const value = place.value?.location?.coordinates
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)) return null
  const [lng, lat] = value
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? value : null
})
const mapUrl = computed(() => {
  if (coordinates.value) {
    const point = coordinates.value.join(',')
    return `https://yandex.ru/maps/?ll=${encodeURIComponent(point)}&z=16&pt=${encodeURIComponent(point + ',pm2rdm')}`
  }
  return place.value?.location?.name ? `https://yandex.ru/maps/?text=${encodeURIComponent(place.value.location.name)}` : ''
})
const directionsUrl = computed(() => {
  if (!coordinates.value) return ''
  const [lng, lat] = coordinates.value
  return `https://yandex.ru/maps/?rtext=~${lat}%2C${lng}&rtt=auto`
})
const website = computed(() => {
  const raw = place.value?.website?.trim()
  if (!raw) return ''
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
})
const websiteLabel = computed(() => website.value ? new URL(website.value).hostname.replace(/^www\./, '') : '')
const phoneUrl = computed(() => `tel:${String(place.value?.phone || '').replace(/[^+\d]/g, '')}`)
const description = computed(() => publicRichText(place.value?.description))
const advices = computed(() => publicRichText(place.value?.advicesForTourists))
const trips = computed(() => (place.value?.trips || []).filter(trip => {
  if (!trip?._id || !trip?.name) return false
  // The detail API already filters public trips and projects only _id/name.
  // If a fuller object supplies statuses, enforce the same public rules.
  const hasStatus = ['isModerated', 'isHidden', 'rejected'].some(key => Object.hasOwn(trip, key))
  return !hasStatus || (trip.isModerated === true && trip.isHidden === false && trip.rejected === false)
}))
async function loadPlace() {
  const current = ++request
  place.value = null
  loadError.value = ''
  loading.value = true
  if (!id.value) { loadError.value = 'Не указано место для просмотра.'; loading.value = false; return }
  try {
    const placeId = id.value
    if (!/^[a-f\d]{24}$/i.test(placeId)) { loadError.value = 'Место не найдено.'; return }
    const response = await PlaceService.getById(placeId)
    if (current !== request) return
    if (!response?.data?._id) { loadError.value = 'Место не найдено.'; return }
    place.value = response.data
  } catch (error) {
    if (current !== request) return
    loadError.value = error?.response?.status === 404 ? 'Место не найдено.' : 'Не удалось загрузить место. Попробуйте ещё раз.'
  } finally { if (current === request) loading.value = false }
}
watch(id, loadPlace, { immediate: true })
useHead(computed(() => ({
  title: place.value?.name || 'Место — Города и веси',
  link: id.value ? [{ rel: 'canonical', href: `https://gorodaivesi.ru/place?_id=${encodeURIComponent(id.value)}` }] : [],
  meta: [
    { property: 'og:url', content: id.value ? `https://gorodaivesi.ru/place?_id=${encodeURIComponent(id.value)}` : '' },
    { name: 'description', content: place.value?.shortDescription || '' },
    { property: 'og:title', content: place.value?.name || 'Место — Города и веси' },
    { property: 'og:description', content: place.value?.shortDescription || '' },
    { property: 'og:image', content: place.value?.images?.[0] || '' },
  ],
})))
</script>

<template>
  <main class="place-detail">
    <BackButtonAdaptive :backRoute="hasHistory ? null : backRoute" />
    <div v-if="loading" class="place-detail__loading" role="status" aria-label="Загрузка места"><a-spin size="large" /></div>
    <section v-else-if="loadError" class="place-detail__error" role="alert">
      <h1>{{ loadError }}</h1>
      <a-button v-if="id" @click="loadPlace">Попробовать снова</a-button>
      <RouterLink :to="{ name: 'Places' }">Все места</RouterLink>
    </section>
    <template v-else-if="place">
      <header class="place-detail__header">
        <p v-if="place.category" class="place-detail__category">{{ place.category }}</p>
        <h1>{{ place.name }}</h1>
      </header>
      <div class="place-detail__layout">
        <div class="place-detail__gallery">
          <TripGallery :key="place._id" :images="place.images || []" :name="place.name" subject="места" />
          <p v-if="place.shortDescription" class="place-detail__intro">{{ place.shortDescription }}</p>
          </div>
        <div class="place-detail__story">
          <section v-if="description" class="place-detail__section"><h2>О месте</h2><div class="place-detail__prose" v-html="description"></div></section>
          <section v-if="advices" class="place-detail__section"><h2>Советы туристам</h2><div class="place-detail__prose" v-html="advices"></div></section>
          <section v-if="trips.length" class="place-detail__section">
            <h2>Посетить с туром</h2>
            <RouterLink v-for="trip in trips" :key="trip._id" :to="{ path: '/trip', query: { _id: trip._id, history: 'true' } }" class="place-detail__trip">{{ trip.name }}<MdiIcon name="arrow-right" size="20px" /></RouterLink>
          </section>
        </div>
        <aside class="place-detail__practical" aria-label="Информация для посещения">
          <section v-if="mapUrl" class="place-detail__location">
            <h2>Как добраться</h2>
            <p v-if="place.location?.name" class="place-detail__address"><MdiIcon name="map-marker-outline" size="22px" />{{ place.location.name }}</p>
            <p v-if="coordinates" class="place-detail__coordinates">{{ coordinates[1] }}, {{ coordinates[0] }}</p>
            <a v-if="directionsUrl" :href="directionsUrl" target="_blank" rel="noopener noreferrer" class="place-detail__directions">Построить маршрут<MdiIcon name="arrow-top-right" size="20px" /></a>
            <a :href="mapUrl" target="_blank" rel="noopener noreferrer" class="place-detail__map-link">Открыть в Яндекс Картах<MdiIcon name="arrow-top-right" size="16px" /></a>
          </section>
          <dl class="place-detail__facts">
            <div v-if="place.openingHours"><dt>Часы работы</dt><dd>{{ place.openingHours }}</dd></div>
            <div v-if="place.price"><dt>Стоимость посещения</dt><dd>{{ place.price }}</dd></div>
            <div v-if="place.phone"><dt>Телефон</dt><dd><a :href="phoneUrl">{{ place.phone }}</a></dd></div>
            <div v-if="website"><dt>Сайт / соцсеть</dt><dd><a :href="website" target="_blank" rel="noopener noreferrer">{{ websiteLabel }}<MdiIcon name="arrow-top-right" size="16px" /></a></dd></div>
          </dl>
        </aside>
      </div>
    </template>
  </main>
</template>

<style scoped>
.place-detail { max-width: 1240px; width: calc(100% - 80px); margin: 0 auto 72px; color: #434343; }
.place-detail__loading { display: grid; place-items: center; min-height: 50vh; }
.place-detail__error { padding: 28px 0 80px; }
.place-detail__error > a { margin-left: 20px; }
.place-detail__header { margin: 18px 0 28px; }
.place-detail__category { color: #667479; font-size: 14px; margin: 0 0 10px; }
.place-detail h1 { margin: 0; font-size: clamp(28px, 3.4vw, 44px); line-height: 1.17; font-weight: 600; color: #434343; overflow-wrap: anywhere; }
.place-detail h2 { margin: 0 0 18px; font-size: 24px; line-height: 1.3; font-weight: 500; color: #434343; }
.place-detail__layout { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 0 40px; align-items: start; grid-template-areas: "gallery practical" "story practical"; }
.place-detail__gallery { grid-area: gallery; min-width: 0; }
.place-detail__story { grid-area: story; min-width: 0; }
.place-detail__practical { grid-area: practical; min-width: 0; }
.place-detail__intro { margin: 24px 0 28px; font-size: 18px; line-height: 1.65; white-space: pre-line; overflow-wrap: anywhere; }
.place-detail__section { border-top: 1px solid #e7ebed; padding: 28px 0; }
.place-detail__story > .place-detail__section:first-of-type { margin-top: 0; }
.place-detail__prose { font-size: 16px; line-height: 1.75; overflow-wrap: anywhere; }
.place-detail__prose :deep(p:last-child) { margin-bottom: 0; }
.place-detail__prose :deep(img) { max-width: 100%; height: auto; }
.place-detail__prose :deep(iframe) { max-width: 100%; }
.place-detail__prose :deep(a), .place-detail__facts a, .place-detail__map-link { color: #197c9e; }
.place-detail__location { padding: 2px 0 28px; }
.place-detail__address { display: flex; align-items: flex-start; gap: 10px; margin: 0; font-size: 17px; line-height: 1.6; overflow-wrap: anywhere; }
.place-detail__address :deep(.mdi-icon) { flex-shrink: 0; color: #6b8c94; margin-top: 3px; }
.place-detail__coordinates { color: #778086; margin: 9px 0 0; font-size: 13px; overflow-wrap: anywhere; }
.place-detail__directions { display: flex; justify-content: center; align-items: center; gap: 12px; padding: 12px 18px; min-height: 48px; border-radius: 14px; background: #ff6600; color: white; font-size: 16px; font-weight: 500; margin-top: 24px; }
.place-detail__directions:hover { background: #e95d00; color: white; }
.place-detail__map-link { display: flex; justify-content: center; align-items: center; gap: 8px; padding: 13px 0 0; font-size: 14px; }
.place-detail__facts { margin: 0; }
.place-detail__facts > div { padding: 20px 0; border-top: 1px solid #e7ebed; }
.place-detail__facts dt { color: #778086; font-size: 14px; margin-bottom: 6px; }
.place-detail__facts dd { margin: 0; font-size: 16px; line-height: 1.65; white-space: pre-line; overflow-wrap: anywhere; }
.place-detail__facts a { display: inline-flex; align-items: center; gap: 8px; }
.place-detail__trip { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 16px 0; border-bottom: 1px solid #e7ebed; color: #434343; font-size: 16px; line-height: 1.5; }
.place-detail__trip :deep(.mdi-icon) { flex-shrink: 0; color: #197c9e; }
.place-detail a:focus-visible { outline: 3px solid #ff6600; outline-offset: 4px; }
@media (max-width: 900px) { .place-detail { width: calc(100% - 48px); } .place-detail__layout { gap: 26px; } }
@media (max-width: 700px) {
  .place-detail { width: calc(100% - 32px); margin-bottom: 40px; }
  .place-detail__header { margin: 14px 0 22px; }
  .place-detail__category { font-size: 12px; }
  .place-detail h1 { font-size: 30px; line-height: 1.2; }
  .place-detail h2 { font-size: 23px; }
  .place-detail__layout { grid-template-columns: minmax(0, 1fr); grid-template-areas: "gallery" "practical" "story"; gap: 0; }
  .place-detail__gallery, .place-detail__story, .place-detail__practical { width: 100%; }
  .place-detail__intro { font-size: 17px; margin-top: 20px; }
  .place-detail__section { padding: 24px 0; }
  .place-detail__practical { border-top: 1px solid #e7ebed; padding-top: 24px; }
}
</style>
