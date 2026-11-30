<script setup>
import { ref, watch, onBeforeUnmount, reactive, computed } from "vue";
import VueDatePicker from '@vuepic/vue-datepicker';
import { useShare } from '@vueuse/core'
import { message } from "ant-design-vue";
import '@vuepic/vue-datepicker/dist/main.css'
import BackButtonAdaptive from "../components/BackButtonAdaptive.vue";
import BuyExcursionDates from "../components/BuyExcursionDates.vue";
import BuyExcursionDialog from "../components/BuyExcursionDialog.vue";
import TripGallery from "../components/trip/TripGallery.vue";
import { useHead } from "@unhead/vue";


import { useRoute, useRouter } from "vue-router";
import { useExcursion } from "../stores/excursion.js";
import { useAuth } from "../stores/auth";
import { useGuide } from "../stores/guide";

const route = useRoute();
const router = useRouter()
const excursionId = computed(() => typeof route.query._id === 'string' ? route.query._id : '')
const PUBLIC_ORIGIN = 'https://gorodaivesi.ru'

const excursionStore = useExcursion();
const userStore = useAuth()
const guideStore = useGuide()

let excursion = ref({});
let selectedDate = ref({})
let buy = ref(false)
let open = ref(false)
const loading = ref(true)
const loadError = ref('')
const submitting = ref(false)
let loadVersion = 0

const hasDates = computed(() => Boolean(excursion.value.dates?.length))
const schedule = ref(null)
const deadlineLabel = computed(() => {
  const value = String(excursion.value.deadline ?? '').trim()
  return /^\d+$/.test(value) ? `${value} дн.` : value
})
const typeLabels = computed(() => {
  const type = excursion.value.excursionType || {}
  return [type.type, type.directionType, type.directionPlace].filter(Boolean)
})
const formatPrice = value => new Intl.NumberFormat('ru-RU').format(Number(value))
const priceSummary = computed(() => {
  const prices = excursion.value.prices || []
  if (!prices.length) return 'Бесплатно'
  const values = prices.map(item => Number(item.price)).filter(Number.isFinite)
  if (!values.length) return 'Стоимость по категориям'
  const min = Math.min(...values)
  return `${new Set(values).size > 1 ? 'от ' : ''}${formatPrice(min)} ₽`
})
function chooseExcursion() {
  if (hasDates.value) {
    schedule.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    schedule.value?.focus({ preventScroll: true })
  } else if (!userStore.isAuth) {
    router.push({ path: '/auth', query: { redirect: route.fullPath } })
  } else if (checkRealEmail()) open.value = true
}

const backRoute = computed(() => ({ name: 'ExcursionsPage', hash: excursionId.value ? `#${excursionId.value}` : '' }));

let fullinfo = reactive({
  fullname: "",
  phone: "",
  date: "",
  maxPeople: ""
})

const link = computed(() => `${PUBLIC_ORIGIN}/excursion?_id=${encodeURIComponent(excursionId.value)}`)
const firstImage = computed(() => (excursion.value.images || []).find(image => typeof image === 'string' && image.trim()) || '')

const options = computed(() => ({ url: link.value, title: excursion.value.name }))


useHead(computed(() => ({
  title: excursion.value?.name,
  meta: [
    {
      name: "description",
      content: excursion.value?.description,
    },
    {
      property: "og:title",
      content: excursion.value?.name,
    },
    {
      property: "og:description",
      content: excursion.value?.description,
    },
    {
      property: "og:image",
      content: firstImage.value,
    },

    {
      property: "og:url",
      content: link.value,
    },
  ],
  link: [{ rel: "canonical", href: link.value }],
})));



const { isSupported, share } = useShare(options)

async function startShare() {
  return share().catch(err => {
    console.log(err);
  })
}

// вошёл через VK и не указал почту — покупка недоступна, ведём в кабинет
function checkRealEmail() {
  if (userStore.needRealEmail()) {
    message.warning("Укажите вашу почту в личном кабинете — на неё приходят билеты и уведомления о заказах");
    router.push("/cabinet/me");
    return false;
  }
  return true;
}

function openBuyDialog(timeInfo) {
  if (!checkRealEmail()) return

  if (selectedDate.value._id) return
  for (let date of excursion.value.dates || []) {
    for (let t of date.times) {
      if (t._id == timeInfo.time._id) {
        selectedDate.value = {
          date: date.date,
          time: timeInfo.time,
          bookingsCount: timeInfo.bookingsCount
        }
        break
      }
    }
  }
}
function closeBuyDialog() {
  // selectedDate.value = {}
  buy.value = !buy.value
}

function resetOrderForm() {
  Object.assign(fullinfo, {
    fullname: userStore.user.fullinfo?.fullname || '',
    phone: userStore.user.fullinfo?.phone || '',
    date: '',
    maxPeople: ''
  })
}

async function order() {
  if (submitting.value || !excursion.value._id) return
  if (!fullinfo.fullname?.trim() || !fullinfo.phone?.trim() || !fullinfo.date || !Number.isFinite(Number(fullinfo.maxPeople)) || Number(fullinfo.maxPeople) <= 0) {
    message.warning('Заполните все поля и укажите количество человек больше нуля')
    return
  }
  if (!checkRealEmail()) return
  const version = loadVersion
  const currentExcursion = excursion.value
  submitting.value = true
  try {
    const response = await excursionStore.order({ ...fullinfo }, currentExcursion._id, currentExcursion.name, currentExcursion.author)
    if (version !== loadVersion) return
    if (response?.status !== 200) throw new Error('Ошибка заказа')
    open.value = false
    resetOrderForm()
    message.success('Заявка отправлена')
  } catch (error) {
    if (version === loadVersion) message.error('Не удалось отправить заявку. Данные сохранены, попробуйте ещё раз.')
  } finally {
    if (version === loadVersion) submitting.value = false
  }
}

async function loadExcursion(id) {
  const version = ++loadVersion
  loading.value = true
  loadError.value = ''
  open.value = false
  selectedDate.value = {}
  buy.value = false
  submitting.value = false
  excursion.value = {}
  resetOrderForm()
  try {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new Error('Некорректный адрес экскурсии')
    const response = await excursionStore.getExcursionById(id)
    if (version !== loadVersion) return
    if (!response?.data?._id || response.data._id !== id) throw new Error('Экскурсия не найдена')
    const data = response.data
    const guideIds = [...new Set((data.guides || []).map(guide => typeof guide === 'string' ? guide : guide?._id).filter(Boolean))]
    excursion.value = { ...data, guides: [] }
    loading.value = false
    const guideResults = await Promise.allSettled(guideIds.map(async guideId => {
      const response = await guideStore.getGuideById(guideId)
      const guide = response?.data
      const label = [guide?.name, guide?.surname].filter(Boolean).join(' ').trim()
      if (!guide?._id || guide._id !== guideId || !label) return null
      return { image: guide.image, label, _id: guide._id }
    }))
    if (version === loadVersion) excursion.value.guides = guideResults.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : [])
  } catch (error) {
    if (version === loadVersion) loadError.value = 'Не удалось загрузить экскурсию. Попробуйте ещё раз или вернитесь в каталог.'
  } finally {
    if (version === loadVersion) loading.value = false
  }
}
watch(excursionId, id => loadExcursion(id), { immediate: true })
onBeforeUnmount(() => { loadVersion++ })
</script>
<template>
  <main class="excursion-detail">
    <div v-if="loading" class="excursion-detail__loading" role="status" aria-label="Загрузка экскурсии"><a-spin size="large" /></div>
    <section v-else-if="loadError" class="excursion-detail__error" role="alert">
      <BackButtonAdaptive :backRoute="backRoute" />
      <h1>Экскурсия недоступна</h1>
      <p>{{ loadError }}</p>
      <a-button type="primary" @click="loadExcursion(excursionId)">Попробовать ещё раз</a-button>
    </section>
    <template v-else>
      <BackButtonAdaptive :backRoute="backRoute" />
      <header class="excursion-detail__header">
        <div>
          <div v-if="typeLabels.length" class="excursion-detail__types"><span v-for="label in typeLabels" :key="label">{{ label }}</span></div>
          <h1>{{ excursion.name }}</h1>
        </div>
        <button v-if="isSupported" type="button" class="excursion-detail__share" @click="startShare" aria-label="Поделиться экскурсией">
          <MdiIcon name="share-variant-outline" size="21px" /><span>Поделиться</span>
        </button>
      </header>
      <div class="excursion-detail__hero">
        <TripGallery :images="excursion.images" :name="excursion.name" subject="экскурсии" />
        <aside class="excursion-detail__booking" aria-label="Условия экскурсии">
          <div class="excursion-detail__facts">
            <div v-if="excursion.duration"><MdiIcon name="clock-outline" size="22px" /><div><span>Продолжительность</span><strong>{{ excursion.duration }}</strong></div></div>
            <div v-if="excursion.startPlace"><MdiIcon name="map-marker-outline" size="22px" /><div><span>Место начала</span><strong>{{ excursion.startPlace }}</strong></div></div>
            <div v-if="excursion.minAge != null"><MdiIcon name="account-outline" size="22px" /><div><span>Минимальный возраст</span><strong>{{ excursion.minAge }}+</strong></div></div>
            <div v-if="excursion.minPeople != null || excursion.maxPeople != null"><MdiIcon name="account-group-outline" size="22px" /><div><span>Группа</span><strong><template v-if="excursion.minPeople != null">От {{ excursion.minPeople }}</template><template v-if="excursion.maxPeople != null"> до {{ excursion.maxPeople }}</template> человек</strong></div></div>
          </div>
          <div class="excursion-detail__price-block">
            <div class="excursion-detail__price">{{ priceSummary }}</div>
            <dl v-if="excursion.prices?.length" class="excursion-detail__prices">
              <div v-for="(item, index) in excursion.prices" :key="index"><dt>{{ item.type }}</dt><dd>{{ Number(item.price) === 0 ? 'Бесплатно' : `${formatPrice(item.price)} ₽` }}</dd></div>
            </dl>
          </div>
          <p class="excursion-detail__booking-note"><strong>{{ hasDates ? 'По расписанию' : 'На заказ' }}</strong><span v-if="!hasDates && deadlineLabel">Срок подачи заявки: {{ deadlineLabel }}</span><span v-else-if="hasDates">Выберите дату и время в расписании.</span></p>
          <a-button type="primary" class="excursion-detail__cta" @click="chooseExcursion">{{ hasDates ? 'Выбрать дату и время' : 'Заказать экскурсию' }}<MdiIcon name="arrow-right" size="20px" /></a-button>
          <p v-if="!hasDates && !userStore.isAuth" class="excursion-detail__auth-note">Для заявки потребуется вход или регистрация</p>
        </aside>
      </div>
      <div class="excursion-detail__content">
        <div class="excursion-detail__story">
          <section v-if="excursion.description" class="excursion-detail__section"><h2>Об экскурсии</h2><p class="excursion-detail__prose">{{ excursion.description }}</p></section>
          <section v-if="excursion.requirements" class="excursion-detail__section"><h2>Что нужно знать</h2><p class="excursion-detail__prose">{{ excursion.requirements }}</p></section>
          <section ref="schedule" tabindex="-1" class="excursion-detail__section excursion-detail__schedule" aria-labelledby="excursion-schedule-title">
            <h2 id="excursion-schedule-title">{{ hasDates ? 'Даты и время' : 'Экскурсия на заказ' }}</h2>
            <template v-if="!hasDates">
              <p>Экскурсия проводится по заявкам.<template v-if="deadlineLabel"> Срок подачи заявки: {{ deadlineLabel }}</template></p>
              <a-button type="primary" class="excursion-detail__cta excursion-detail__cta--inline" @click="chooseExcursion">Оставить заявку</a-button>
            </template>
            <template v-else><p class="excursion-detail__schedule-hint">Выберите удобное время, чтобы перейти к оформлению.</p><BuyExcursionDates :max-people="excursion.maxPeople" :excursionId="excursion._id" :buy="buy" @buy-excursion="openBuyDialog" /></template>
            <BuyExcursionDialog :key="excursion._id" :selectedDate="selectedDate" :excursion="excursion" @close="closeBuyDialog" />
          </section>
        </div>
        <aside class="excursion-detail__practical">
          <section class="excursion-detail__section"><h2>Организация</h2>
            <dl class="excursion-detail__organization">
              <div v-if="excursion.organizer"><dt>Организатор</dt><dd>{{ excursion.organizer }}</dd></div>
              <div><dt>Доступность для людей с ОВЗ</dt><dd>{{ excursion.availability ? 'Доступно' : 'Недоступно' }}</dd></div>
            </dl>
          </section>
          <section v-if="excursion.guides?.length" class="excursion-detail__section"><h2>Ваши гиды</h2><RouterLink v-for="guide in excursion.guides" :key="guide._id" :to="`/guide?_id=${guide._id}`" class="excursion-detail__guide"><a-avatar :size="48" :src="guide.image" /><span>{{ guide.label }}</span><MdiIcon name="arrow-top-right" size="18px" /></RouterLink></section>
        </aside>
      </div>
        <a-modal v-model:open="open" title="Заявка на экскурсию" :footer="null">

          <div class="mt-16 mb-16">
            <div>
              ФИО
              <a-input v-model:value="fullinfo.fullname"></a-input>
            </div>
            <div>
              Телефон
              <a-input v-model:value="fullinfo.phone"></a-input>
            </div>
            <div>
              Дата экскурсии
              <VueDatePicker v-model="fullinfo.date" locale="ru-Ru" calendar-class-name="dp-custom-calendar"
                placeholder="выберите дату" calendar-cell-class-name="dp-custom-cell" cancel-text="отмена"
                select-text="выбрать" :min-date="new Date()" :enable-time-picker="false" format="dd/MM/yyyy">
                <template #input-icon>
                  <MdiIcon style="font-size: 20px; color: rgba(95, 95, 95, 0.65);" name="calendar-outline"
                    class="ml-8" />
                </template>
              </VueDatePicker>
            </div>
            <div>
              Количество человек
              <a-input v-model:value="fullinfo.maxPeople"></a-input>
            </div>

            <div class="d-flex justify-center mt-8">
              <a-button type="primary" class="lets_go_btn" :loading="submitting" :disabled="submitting" @click="order">Отправить</a-button>

            </div>
          </div>
        </a-modal>
    </template>
  </main>
</template>

<style scoped>
.excursion-detail { max-width: 1240px; width: calc(100% - 80px); margin: 0 auto 72px; color: #434343; }
.excursion-detail__error { padding: 24px 0 80px; }
.excursion-detail__loading { display: grid; place-items: center; min-height: 50vh; }
.excursion-detail__header { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin: 18px 0 28px; }
.excursion-detail h1 { margin: 10px 0 0; font-size: clamp(28px, 3.4vw, 44px); line-height: 1.17; font-weight: 600; color: #434343; overflow-wrap: anywhere; }
.excursion-detail__types { display: flex; flex-wrap: wrap; gap: 6px 16px; color: #667479; font-size: 14px; }
.excursion-detail__share { display: flex; align-items: center; gap: 8px; flex-shrink: 0; padding: 10px 0 10px 12px; background: transparent; border: 0; color: #53656b; font: inherit; cursor: pointer; }
.excursion-detail__hero { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 40px; align-items: start; }
.excursion-detail__booking { padding: 2px 0 0; }
.excursion-detail__facts { display: grid; grid-template-columns: 1fr 1fr; gap: 22px 20px; padding-bottom: 24px; }
.excursion-detail__facts > div { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.excursion-detail__facts > div:nth-child(2) { grid-column: 1 / -1; grid-row: 2; }
.excursion-detail__facts :deep(.mdi-icon) { color: #6b8c94; flex-shrink: 0; }
.excursion-detail__facts span { display: block; color: #778086; font-size: 13px; line-height: 1.5; margin-bottom: 3px; }
.excursion-detail__facts strong { display: block; font-size: 16px; line-height: 1.5; font-weight: 500; overflow-wrap: anywhere; }
.excursion-detail__price-block { border-top: 1px solid #e7ebed; padding-top: 19px; }
.excursion-detail__price { color: #343f43; font-size: 30px; line-height: 1.2; font-weight: 600; }
.excursion-detail__prices { margin: 16px 0 0; font-size: 14px; line-height: 1.6; }
.excursion-detail__prices > div { display: flex; justify-content: space-between; gap: 16px; margin-top: 5px; }
.excursion-detail__prices dt { color: #687579; }
.excursion-detail__prices dd { margin: 0; white-space: nowrap; font-weight: 500; }
.excursion-detail__booking-note { margin: 20px 0 16px; font-size: 14px; line-height: 1.6; color: #687579; }
.excursion-detail__booking-note strong { display: block; color: #434343; font-weight: 500; }
.excursion-detail__cta { width: 100%; height: auto; min-height: 48px; white-space: normal; display: flex; align-items: center; justify-content: center; gap: 12px; border-radius: 14px; font-size: 16px; font-weight: 500; padding: 12px 18px; }
.excursion-detail__cta--inline { width: auto; margin-top: 20px; }
.excursion-detail__auth-note { font-size: 12px; text-align: center; color: #7a858a; margin: 10px 0 0; }
.excursion-detail__content { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 40px; margin-top: 38px; }
.excursion-detail__section { padding: 28px 0; border-top: 1px solid #e7ebed; }
.excursion-detail h2 { margin: 0 0 18px; color: #434343; font-size: 24px; line-height: 1.3; font-weight: 500; }
.excursion-detail p { line-height: 1.75; }
.excursion-detail__prose { white-space: pre-line; margin: 0; font-size: 16px; overflow-wrap: anywhere; }
.excursion-detail__schedule { scroll-margin-top: 100px; }
.excursion-detail__schedule-hint { color: #687579; margin: -4px 0 24px; }
.excursion-detail__organization { margin: 0; }
.excursion-detail__organization > div + div { margin-top: 22px; }
.excursion-detail__organization dt { color: #778086; font-size: 14px; margin-bottom: 5px; }
.excursion-detail__organization dd { margin: 0; font-size: 16px; }
.excursion-detail__guide { display: flex; align-items: center; gap: 12px; color: #434343; margin-top: 16px; }
.excursion-detail__guide > span:nth-child(2) { flex: 1; }
.excursion-detail__share:focus-visible, .excursion-detail__guide:focus-visible { outline: 3px solid #ff6600; outline-offset: 4px; }
@media (max-width: 900px) { .excursion-detail { width: calc(100% - 48px); } .excursion-detail__hero, .excursion-detail__content { gap: 26px; } .excursion-detail__facts { gap: 18px 12px; } }
@media (max-width: 700px) {
  .excursion-detail { width: calc(100% - 32px); margin-bottom: 40px; }
  .excursion-detail__header { gap: 12px; margin: 14px 0 22px; align-items: flex-start; }
  .excursion-detail__types { font-size: 12px; gap: 4px 10px; }
  .excursion-detail h1 { font-size: 30px; line-height: 1.2; }
  .excursion-detail__share { padding: 0; margin-top: 4px; }
  .excursion-detail__share span { display: none; }
  .excursion-detail__hero, .excursion-detail__content { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .excursion-detail__facts { padding: 0 0 22px; gap: 18px 20px; }
  .excursion-detail__content { margin-top: 28px; gap: 0; }
  .excursion-detail__section { padding: 24px 0; }
  .excursion-detail h2 { font-size: 23px; }
  .excursion-detail__price { font-size: 28px; }
}
</style>
