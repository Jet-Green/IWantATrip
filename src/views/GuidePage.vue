<script setup>
import '../assets/styles/public-actions.css'
import { ref, watch, computed } from 'vue'
import BackButtonAdaptive from '../components/BackButtonAdaptive.vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useGuide } from '../stores/guide'

const route = useRoute()
const guideStore = useGuide()
const guide = ref(null)
const excursions = ref([])
const loading = ref(true)
const loadError = ref('')
const excursionsLoading = ref(false)
const excursionsError = ref(false)
const imageError = ref(false)
let loadVersion = 0
const guideId = computed(() => typeof route.query._id === 'string' ? route.query._id : '')
const backRoute = computed(() => ({ name: 'Guides', hash: guideId.value ? `#${guideId.value}` : '' }))
const fullName = computed(() => [guide.value?.name, guide.value?.surname].filter(Boolean).join(' ') || 'Гид')
const initials = computed(() => fullName.value.split(' ').slice(0, 2).map(word => word[0]).join(''))
const publicLink = computed(() => `https://gorodaivesi.ru/guide?_id=${encodeURIComponent(guideId.value)}`)
const phoneLink = computed(() => String(guide.value?.phone || '').replace(/[^\d+]/g, ''))
const emailLink = computed(() => `mailto:${encodeURIComponent(String(guide.value?.email || '').trim())}`)
const socialLink = computed(() => {
  const value = String(guide.value?.socialMedia || '').trim()
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') && !/\s/.test(value) ? url.href : ''
  } catch { return '' }
})
const hasContacts = computed(() => Boolean(guide.value?.phone || guide.value?.email || guide.value?.socialMedia))
function hasFutureDates(excursion) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return (excursion.dates || []).some(item => item?.date && new Date(item.date.year, item.date.month, item.date.day) >= today)
}
const sortedExcursions = computed(() => [...excursions.value].sort((a, b) => Number(hasFutureDates(b)) - Number(hasFutureDates(a))))
const directions = computed(() => [...new Set(excursions.value.flatMap(item => [item.excursionType?.directionType, item.excursionType?.directionPlace]).filter(value => typeof value === 'string' && value.trim()))])
function priceLabel(excursion) {
  if (!Array.isArray(excursion.prices)) return 'Стоимость уточняйте'
  if (!excursion.prices.length) return 'Бесплатно'
  const prices = excursion.prices.filter(item => item.price !== null && item.price !== '').map(item => Number(item.price)).filter(Number.isFinite)
  return prices.length ? `от ${new Intl.NumberFormat('ru-RU').format(Math.min(...prices))} ₽` : 'Стоимость уточняйте'
}
async function loadExcursions(id = guideId.value, version = loadVersion) {
  excursionsLoading.value = true
  excursionsError.value = false
  try {
    const response = await guideStore.getGuideExcursions(id)
    if (!Array.isArray(response?.data)) throw new Error('Invalid excursions response')
    // Match the public catalog: only explicitly approved, visible excursions.
    if (version === loadVersion) excursions.value = response.data.filter(item =>
      item?._id && item.isModerated === true && item.isHidden === false
    )
  } catch {
    if (version === loadVersion) excursionsError.value = true
  } finally {
    if (version === loadVersion) excursionsLoading.value = false
  }
}
async function loadGuide() {
  const version = ++loadVersion
  const id = guideId.value
  guide.value = null
  excursions.value = []
  loadError.value = ''
  excursionsError.value = false
  excursionsLoading.value = false
  imageError.value = false
  loading.value = true
  if (!id) {
    loadError.value = 'Не указан гид. Вернитесь в каталог и выберите профиль.'
    loading.value = false
    return
  }
  try {
    const response = await guideStore.getGuideById(id)
    if (!response?.data?._id) throw new Error('Guide not found')
    if (version !== loadVersion) return
    guide.value = response.data
    loading.value = false
    await loadExcursions(id, version)
  } catch {
    if (version === loadVersion) loadError.value = 'Не удалось загрузить профиль гида. Попробуйте ещё раз или выберите другого гида в каталоге.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}
watch(guideId, loadGuide, { immediate: true })
useHead(computed(() => ({
  title: `${fullName.value} — гид | Города и веси`,
  meta: [
    { name: 'description', content: guide.value?.offer || '' },
    { property: 'og:title', content: fullName.value },
    { property: 'og:description', content: guide.value?.offer || '' },
    { property: 'og:image', content: guide.value?.image || '' },
    { property: 'og:url', content: publicLink.value },
  ],
  link: [{ rel: 'canonical', href: publicLink.value }],
})))
</script>

<template>
  <article class="guide-detail" :aria-busy="loading">
    <BackButtonAdaptive :backRoute="backRoute" />
    <div v-if="loading" class="guide-detail__loading" role="status"><a-spin /><span>Загружаем профиль гида…</span></div>
    <section v-else-if="loadError" class="guide-detail__error" role="alert">
      <h1>Профиль недоступен</h1><p>{{ loadError }}</p>
      <a-button class="public-action" v-if="guideId" type="primary" @click="loadGuide">Попробовать ещё раз</a-button>
      <router-link to="/guides" class="guide-detail__catalog-link">Все гиды</router-link>
    </section>
    <template v-else-if="guide">
      <header class="guide-detail__header">
        <div class="guide-detail__meta"><span>{{ guide.type || 'Гид' }}</span><span v-if="guide.location?.name">{{ guide.location.name }}</span></div>
        <h1>{{ fullName }}</h1>
      </header>
      <div class="guide-detail__hero">
        <div class="guide-detail__portrait">
          <img v-if="guide.image && !imageError" :src="guide.image" :alt="fullName" @error="imageError = true" />
          <div v-else class="guide-detail__initials" role="img" :aria-label="fullName">{{ initials }}</div>
        </div>
        <div class="guide-detail__intro">
          <h2>Знакомьтесь с вашим гидом</h2>
          <p v-if="guide.offer" class="guide-detail__offer">{{ guide.offer }}</p>
          <dl class="guide-detail__facts">
            <div v-if="guide.location?.name"><dt>Город</dt><dd>{{ guide.location.name }}</dd></div>
            <div v-if="guide.type"><dt>Статус</dt><dd>{{ guide.type }}</dd></div>
          </dl>
          <div class="guide-detail__contacts">
            <h2>Связаться с гидом</h2>
            <p class="guide-detail__hint">{{ hasContacts ? 'Уточните маршрут и детали экскурсии напрямую.' : 'Гид пока не указал контакты для связи.' }}</p>
            <div v-if="phoneLink || guide.email" class="guide-detail__contact-methods">
              <a v-if="phoneLink" class="public-action guide-detail__phone" :href="`tel:${phoneLink}`">
                <MdiIcon name="phone-outline" size="20px" />{{ guide.phone }}
              </a>
              <a v-if="guide.email" :class="phoneLink ? 'public-text-link' : 'public-action'" :href="emailLink">
                {{ guide.email }}
              </a>
            </div>
            <p v-if="guide.socialMedia" class="guide-detail__social-text">
              <a v-if="socialLink" class="public-text-link" :href="socialLink" target="_blank" rel="noopener noreferrer">{{ socialLink.replace(/^https?:\/\//i, '') }}</a>
              <template v-else>{{ guide.socialMedia }}</template>
            </p>
          </div>
        </div>
      </div>
      <section v-if="guide.description" class="guide-detail__section guide-detail__about">
        <h2>О гиде</h2><p>{{ guide.description }}</p>
      </section>
      <section v-if="directions.length" class="guide-detail__section">
        <h2>Направления экскурсий</h2>
        <div class="guide-detail__directions"><span v-for="direction in directions" :key="direction">{{ direction }}</span></div>
      </section>
      <section class="guide-detail__section" :aria-busy="excursionsLoading">
        <div class="guide-detail__section-heading"><h2>Экскурсии с гидом</h2><span v-if="excursions.length">{{ excursions.length }}</span></div>
        <p v-if="excursionsLoading" role="status">Загружаем экскурсии…</p>
        <div v-else-if="excursionsError" role="alert"><p>Не удалось загрузить экскурсии гида.</p><a-button class="public-action" @click="loadExcursions()">Попробовать ещё раз</a-button></div>
        <div v-else-if="sortedExcursions.length" class="guide-detail__excursions">
          <router-link v-for="excursion in sortedExcursions" :key="excursion._id" :id="excursion._id" class="guide-detail__card" :to="{ path: '/excursion', query: { _id: excursion._id } }">
            <div class="guide-detail__card-image"><img v-if="excursion.images?.[0]" :src="excursion.images[0]" alt="" loading="lazy" @error="$event.target.style.visibility = 'hidden'" /><MdiIcon v-else name="image-outline" size="32px" /></div>
            <div class="guide-detail__card-content"><h3>{{ excursion.name || 'Экскурсия' }}</h3><p v-if="excursion.excursionType?.type || excursion.duration">{{ [excursion.excursionType?.type, excursion.duration].filter(Boolean).join(' · ') }}</p><strong>{{ priceLabel(excursion) }}</strong><span class="guide-detail__card-date">{{ hasFutureDates(excursion) ? 'Есть ближайшие даты' : 'Даты уточняйте у гида' }}</span></div>
          </router-link>
        </div>
        <div v-else class="guide-detail__empty"><p>У гида пока нет опубликованных экскурсий.</p><router-link class="public-action" to="/excursions">Посмотреть все экскурсии <span aria-hidden="true">→</span></router-link></div>
      </section>
    </template>
  </article>
</template>

<style scoped>
.guide-detail { max-width: 1240px; width: calc(100% - 80px); margin: 0 auto 72px; color: #434343; }
.guide-detail__loading { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; min-height: 50vh; }
.guide-detail__error { padding: 24px 0 80px; }
.guide-detail__catalog-link { display: inline-block; margin: 16px; }
.guide-detail__header { margin: 18px 0 28px; }
.guide-detail__meta { display: flex; flex-wrap: wrap; gap: 6px 20px; color: #667479; font-size: 14px; }
.guide-detail h1 { margin: 10px 0 0; color: #434343; font-size: clamp(28px, 3.4vw, 44px); line-height: 1.17; font-weight: 600; overflow-wrap: anywhere; }
.guide-detail h2 { margin: 0 0 18px; font-size: 24px; font-weight: 500; line-height: 1.3; color: #434343; }
.guide-detail__hero { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 40px; align-items: start; }
.guide-detail__portrait { background: #f5f5f5; border-radius: 20px; overflow: hidden; aspect-ratio: 6 / 5; }
.guide-detail__portrait img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 30%; }
.guide-detail__initials { display: grid; place-items: center; height: 100%; color: #777; font-size: 80px; }
.guide-detail__intro { padding-top: 2px; }
.guide-detail__offer { font-size: 18px; line-height: 1.65; white-space: pre-line; overflow-wrap: anywhere; }
.guide-detail__facts { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 24px 0; }
.guide-detail__facts dt { color: #778086; font-size: 13px; margin-bottom: 5px; }
.guide-detail__facts dd { margin: 0; font-weight: 500; overflow-wrap: anywhere; }
.guide-detail__contacts { border-top: 1px solid #e7ebed; padding-top: 24px; }
.guide-detail__contacts h2 { font-size: 21px; margin-bottom: 8px; }
.guide-detail__hint { color: #687579; font-size: 14px; line-height: 1.6; margin-bottom: 18px; }

.guide-detail__contact-methods { display: flex; align-items: center; flex-wrap: wrap; gap: 12px 20px; }
.guide-detail__social-text { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
.guide-detail__contact-methods + .guide-detail__social-text { margin-top: 14px; }
.guide-detail__section { border-top: 1px solid #e7ebed; padding: 28px 0; margin-top: 12px; }
.guide-detail__about { margin-top: 38px; }
.guide-detail__about p { max-width: 820px; font-size: 16px; line-height: 1.8; white-space: pre-line; overflow-wrap: anywhere; }
.guide-detail__directions { display: flex; flex-wrap: wrap; gap: 10px; }
.guide-detail__directions span { border-radius: 10px; padding: 9px 14px; background: #f5f5f5; color: #555; }
.guide-detail__section-heading { display: flex; align-items: baseline; gap: 12px; }
.guide-detail__section-heading > span { color: #778086; }
.guide-detail__excursions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
.guide-detail__card { color: #434343; min-width: 0; border: 1px solid #e7ebed; border-radius: 16px; overflow: hidden; transition: border-color .2s; }
.guide-detail__card:hover { border-color: #ff6600; }
.guide-detail__card-image { aspect-ratio: 3 / 2; background: #f5f5f5; display: flex; align-items: center; justify-content: center; color: #888; }
.guide-detail__card-image img { width: 100%; height: 100%; object-fit: cover; }
.guide-detail__card-content { padding: 18px; }
.guide-detail__card h3 { color: #434343; font-size: 19px; font-weight: 500; line-height: 1.4; margin-bottom: 10px; overflow-wrap: anywhere; }
.guide-detail__card-content p { color: #687579; font-size: 14px; line-height: 1.5; }
.guide-detail__card-content strong { display: block; font-size: 21px; font-weight: 600; }
.guide-detail__card-date { display: block; font-size: 13px; color: #687579; margin-top: 6px; }
.guide-detail__empty { color: #687579; line-height: 1.7; }
.guide-detail a:focus-visible { outline: 3px solid #ff6600; outline-offset: 4px; }
@media (max-width: 900px) {
  .guide-detail__hero { gap: 28px; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .guide-detail__excursions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 600px) {
  .guide-detail { width: calc(100% - 32px); margin-bottom: 40px; }
  .guide-detail__header { margin: 12px 0 22px; }
  .guide-detail__hero { grid-template-columns: minmax(0, 1fr); gap: 26px; }
  .guide-detail__portrait { aspect-ratio: 6 / 5; border-radius: 16px; }
  .guide-detail h2 { font-size: 22px; }
  .guide-detail__offer { font-size: 16px; }
  .guide-detail__about { margin-top: 28px; }
  .guide-detail__excursions { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .guide-detail__facts { gap: 16px; }
}
</style>
