<script setup>
import { computed, ref, watch, markRaw } from "vue";
import { useHead } from "@unhead/vue";
import { useLocations } from "../stores/locations";
import CityHeroImage from "../components/CityHeroImage.vue";
import LocationService from "../service/LocationService";
import { resolveCitySummary } from "../service/citySummaries";
import GeneralLanding from "./GeneralLanding.vue";
import GuideCard from "../components/_guide/guides/GuideCard.vue";
import GuideService from "../service/GuideService";
import rentalMark from "../assets/images/rental-mark.svg";
import Footer from "../components/Footer.vue";
import TripCard from "../components/cards/TripCard.vue";
import ExcursionCard from "../components/_guide/ExcursionCard.vue";
import PlaceCard from "../components/cards/PlaceCard.vue";
import TrackCard from "../components/_guide/TrackCard.vue";
import TripService from "../service/TripService";
import ExcursionService from "../service/ExcursionService";
import PlaceService from "../service/PlaceService";
import TrackService from "../service/TrackService";
import { useCityHeroPhoto } from "../composables/useCityHeroPhoto";

const locations = useLocations();
const city = computed(() =>
  locations.location?._id ? locations.location : null,
);
const cityName = computed(
  () => city.value?.shortName || city.value?.name || "",
);
const freshLocation = ref(null);
const citySummary = computed(() => resolveCitySummary(city.value?._id, freshLocation.value));
let summaryRequest = 0;
async function refreshSummary() {
  const request = ++summaryRequest;
  const id = city.value?._id;
  freshLocation.value = null;
  if (!id) return;
  try {
    const { data } = await LocationService.fetchLocation(id);
    if (request === summaryRequest && city.value?._id === id) freshLocation.value = data;
  } catch {
    // Keep the bundled city text when fresh data is unavailable, never a stale cached override.
  }
}
const { photo } = useCityHeroPhoto(() => city.value?._id);
const imageReady = ref(false);
const showCredit = ref(false);
watch(() => [city.value?._id, photo.value?.image_url], ([id, url], previous) => {
  showCredit.value = false;
  if (!previous || id !== previous[0] || url !== previous[1]) imageReady.value = false;
}, { flush: 'sync' });
const sections = ref([]);
let version = 0;
const services = [
  {
    name: "Туры",
    text: "Поездки с организатором",
    path: "/trips",
    icon: "bus",
  },
  {
    name: "Экскурсии",
    text: "Узнать город ближе",
    path: "/excursions",
    icon: "walk",
  },
  {
    name: "Места",
    text: "Куда заглянуть",
    path: "/places",
    icon: "map-marker-outline",
  },
  {
    name: "Маршруты",
    text: "Прогулки в своём ритме",
    path: "/tracks-list",
    icon: "map-marker-path",
  },
  {
    name: "Гиды",
    text: "Ваши проводники",
    path: "/guides",
    icon: "account-outline",
  },
  {
    name: "Афиша",
    text: "События и впечатления",
    path: "/poster",
    icon: "ticket-outline",
  },
  { name: "Аренда", text: "Общий каталог", path: "/rental", image: rentalMark },
  {
    name: "Транспорт",
    text: "Такси и заказ автобуса",
    path: "/transport",
    icon: "train-car",
  },
  {
    name: "Такси",
    text: "В выбранном городе",
    path: "/taxi",
    icon: "taxi",
  },
  {
    name: "Гостиницы",
    text: "Общий поиск жилья",
    path: "/stay",
    icon: "home-city-outline",
  },
  {
    name: "Фотобанк",
    text: "Город и окрестности",
    path: "/photos",
    icon: "camera-outline",
  },
  {
    name: "Попутчики",
    text: "Найти компанию",
    path: "/companions",
    icon: "account-group-outline",
  },
];
const shownSections = computed(() => {
  const order = { trips: 0, excursions: 1, places: 2, tracks: 3, guides: 4 };
  return [...sections.value].sort((a, b) => order[a.key] - order[b.key]);
});
useHead(
  computed(() => ({
    bodyAttrs: { class: city.value ? "city-home-active" : undefined },
    title: city.value
      ? `${cityName.value}: путешествия и отдых — Города и веси`
      : "Выберите город — Города и веси",
  })),
);
function departureMatches(trip, selected) {
  const start = trip.startLocation;
  return (
    start?._id === selected._id ||
    Boolean(start?.name && start.name === selected.name)
  );
}
async function loadCity() {
  const request = ++version;
  sections.value = [];
  const selected = city.value;
  if (!selected) return;
  const [lon, lat] = selected.coordinates || [];
  const definitions = [
    {
      key: "excursions",
      moreLabel: "Показать ещё экскурсии",
      title: "Экскурсии рядом",
      note: "Посещение музея, предприятия или прогулка по городу с рассказом о том, что вы увидите. В городе и в радиусе 50 км.",
      path: "/excursions",
      empty: "В этом городе пока нет опубликованных экскурсий.",
      component: markRaw(ExcursionCard),
      load: async () =>
        (
          await ExcursionService.getAll(selected._id, 1, {
            query: "",
            withTimes: "все",
          })
        ).data,
    },
    {
      key: "places",
      moreLabel: "Показать ещё места",
      title: "Места, которые стоит увидеть",
      note: "В выбранном городе",
      path: "/places",
      empty: "Места этого города ещё не добавлены.",
      component: markRaw(PlaceCard),
      load: async () =>
        (
          await PlaceService.getAll(1, {
            isModerated: true,
            isHidden: false,
            isRejected: false,
            conditions: { location: selected, locationRadius: 0 },
          })
        ).data,
    },
    {
      key: "tracks",
      moreLabel: "Показать ещё маршруты",
      title: "На прогулку своим ходом",
      note: "Маршруты с остановками в пределах 25 км",
      path: "/tracks-list",
      empty: "Готовых маршрутов рядом пока нет. Начните с интересных мест.",
      component: markRaw(TrackCard),
      load: async () => {
        const data = (
          await TrackService.getAll(1, {
            isActive: true,
            isModerated: true,
            isHidden: false,
            isRejected: false,
            conditions: { location: selected, locationRadius: 25 },
          })
        ).data;
        return Array.isArray(data) ? data : data.tracks || [];
      },
    },
    {
      key: "guides",
      moreLabel: "Показать ещё гидов",
      title: "Гиды рядом",
      note: "В городе и в пределах 50 км",
      path: "/guides",
      empty: "Опубликованных анкет гидов рядом пока нет.",
      component: markRaw(GuideCard),
      load: async () =>
        (
          await GuideService.getGuides(1, {
            search: "",
            isModerated: true,
            isRejected: false,
            isHidden: false,
            location: selected,
            locationRadius: 50,
          })
        ).data,
    },
    {
      key: "trips",
      moreLabel: "Показать ещё туры",
      title: "Ближайшие туры",
      note: "Поездки по готовой программе с отправлением из выбранного города.",
      path: "/trips",
      empty: "Ближайших опубликованных выездов из этого города пока нет.",
      component: markRaw(TripCard),
      load: async () => {
        let found = [];
        for (let page = 1; found.length < 6 && request === version; page++) {
          const data = (
            await TripService.fetchTrips(
              page,
              lon ?? "",
              lat ?? "",
              "",
              "",
              "",
              "",
              "",
              0,
              selected.name,
            )
          ).data;
          if (!Array.isArray(data) || !data.length) break;
          found.push(
            ...data.filter((trip) => departureMatches(trip, selected)),
          );
        }
        return [...new Map(found.map((trip) => [trip._id, trip])).values()];
      },
    },
  ];
  sections.value = definitions.map((definition) => ({
    ...definition,
    items: [],
    loading: true,
    error: false,
  }));
  await Promise.all(
    definitions.map(async (definition) => {
      try {
        const items = await definition.load();
        if (request !== version) return;
        const section = sections.value.find(
          (item) => item.key === definition.key,
        );
        const uniqueItems = [
          ...new Map(
            (Array.isArray(items) ? items : []).map((item) => [item._id, item]),
          ).values(),
        ];
        section.items = uniqueItems.slice(0, 6);

      } catch {
        if (request === version)
          sections.value.find((item) => item.key === definition.key).error =
            true;
      } finally {
        if (request === version)
          sections.value.find((item) => item.key === definition.key).loading =
            false;
      }
    }),
  );
}
watch(
  () => city.value?._id,
  () => {
    loadCity();
    refreshSummary();
  },
  { immediate: true },
);
function sectionProps(section, item) {
  return {
    [{
      trips: "trip",
      excursions: "excursion",
      places: "place",
      tracks: "track",
      guides: "guide",
    }[section.key]]: item,
  };
}
</script>

<template>
  <GeneralLanding v-if="!city" />
  <main v-else class="city-home">
    <section class="city-hero" :class="{ 'has-photo': photo && imageReady }">
      <CityHeroImage
        v-if="photo"
        :key="`${city._id}:${photo.image_url}`"
        class="city-photo"
        :src="photo.image_url"
        :crop="photo.crop"
        :mobile-crop="photo.mobile_crop"
        :alt="cityName"
        @load="imageReady = true"
        @error="imageReady = false"
      />
      <div v-if="photo && imageReady" class="photo-shade"></div>
      <div class="hero-inner">
        <button class="reset-city" @click="locations.resetLocation()">
          <MdiIcon name="arrow-left" :size="16" class="link-arrow" aria-hidden="true" /> Все города
        </button>
        <h1>{{ cityName }}</h1>
        <p v-if="citySummary" class="city-summary" data-testid="city-summary">{{ citySummary }}</p>
        <div class="hero-actions">
          <a href="#city-tours" class="hero-cta"
            >Выбрать тур <MdiIcon name="arrow-right" :size="20" class="link-arrow link-arrow--up" aria-hidden="true" /></a
          >
          <a href="#city-excursions" class="hero-secondary">Найти экскурсию</a>
          <a href="#guide" class="all-services-link">Все разделы <MdiIcon name="arrow-right" :size="16" class="link-arrow link-arrow--down" aria-hidden="true" /></a>
        </div>
      </div>
      <div v-if="photo && imageReady" class="photo-credit">
        Фото:
        <a
          :href="photo.author_url || photo.source_page"
          target="_blank"
          rel="noopener noreferrer"
          >{{ photo.author }}</a
        >
        ·
        <a
          :href="photo.license_url"
          target="_blank"
          rel="noopener noreferrer"
          >{{ photo.license }}</a
        >
        · <button @click="showCredit = true">О снимке</button
        ><a-modal v-model:open="showCredit" title="О снимке" :footer="null"
          ><p>
            <a
              :href="photo.source_page"
              target="_blank"
              rel="noopener noreferrer"
              >{{ photo.title || "Исходная фотография" }}</a
            >
          </p>
          <p>
            Фото:
            <a
              :href="photo.author_url || photo.source_page"
              target="_blank"
              rel="noopener noreferrer"
              >{{ photo.author }}</a
            >
          </p>
          <p>
            Условия использования —
            <a
              :href="photo.license_url"
              target="_blank"
              rel="noopener noreferrer"
              >{{ photo.license }}</a
            >.
          </p>
          <p>
            Формат версии для сайта — WebP. Кадр адаптирован к размеру экрана.
          </p>
          <p v-if="photo.rights_note">{{ photo.rights_note }}</p>
          <a :href="photo.image_url" target="_blank" rel="noopener noreferrer"
            >Открыть фотографию сайта</a
          ></a-modal
        >
      </div>
    </section>

    <div class="page-content">
      <section id="city-content" class="city-content">
        <section
          v-for="section in shownSections"
          :key="`${city._id}-${section.key}`"
          :id="`city-${section.key === 'trips' ? 'tours' : section.key}`"
          class="discovery-section"
          :class="{
            'discovery-section--empty-trips':
              section.key === 'trips' &&
              !section.loading &&
              !section.error &&
              !section.items.length,
          }"
        >
          <div class="section-heading">
            <div>
              <h2 class="discovery-title">{{ section.title }}</h2>
              <p>{{ section.note }}</p>
            </div>
          </div>
          <div
            v-if="section.loading"
            class="loading-grid"
            role="status"
            aria-live="polite"
          >
            <div v-for="n in 3" :key="n"></div>
            <span>Загружаем предложения…</span>
          </div>
          <div v-else-if="section.error" class="empty-state" role="status">
            <p>Не удалось загрузить предложения. Попробуйте ещё раз.</p>
            <button class="text-link" @click="loadCity">
              Повторить загрузку <MdiIcon name="arrow-right" :size="16" class="link-arrow" aria-hidden="true" />
            </button>
          </div>
          <div v-else-if="!section.items.length" class="empty-state">
            <p>{{ section.empty }}</p>
            <router-link :to="section.path" class="text-link"
              >Открыть каталог <MdiIcon name="arrow-right" :size="20" class="link-arrow link-arrow--up" aria-hidden="true" /></router-link
            >
          </div>
          <div v-else class="cards-grid">
            <div
              v-for="item in section.items"
              :key="item._id"
              class="card-wrap"
            >
              <svg
                v-if="section.key === 'trips' || section.key === 'excursions'"
                class="format-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                role="img"
                :aria-label="section.key === 'trips' ? 'Тур' : 'Экскурсия'"
              >
                <title>{{ section.key === 'trips' ? 'Тур' : 'Экскурсия' }}</title>
                <g v-if="section.key === 'trips'">
                  <path d="m2.5 5.5 6-2.5 7 3 6-2.5v15l-6 2.5-7-3-6 2.5z" />
                  <path d="M8.5 3v15m7-12v15" />
                </g>
                <g v-else>
                  <circle cx="14" cy="4" r="2" fill="currentColor" stroke="none" />
                  <path d="m6 12 2-4 4-1 3.5 4 3.5 1M12 7l-2 7 4 2.5 2 5M10 14l-2 5-3 2" stroke-width="2.2" />
                </g>
              </svg>
              <component
                :is="section.component"
                v-bind="sectionProps(section, item)"
                :with-button="section.key === 'guides'"
                @click="
                  section.key === 'excursions'
                    ? $router.push(`/excursion?_id=${item._id}`)
                    : section.key === 'tracks'
                      ? $router.push(`/track?_id=${item._id}`)
                      : null
                "
              />
            </div>
          </div>
          <div
            v-if="!section.loading && !section.error && section.items.length"
            class="section-more"
          >
            <router-link :to="section.path" class="load-more-button">
              {{ section.moreLabel }} <MdiIcon name="arrow-right" :size="20" class="link-arrow link-arrow--up" aria-hidden="true" />
            </router-link>
          </div>
          <router-link
            v-if="section.key === 'trips'"
            to="/catalog"
            class="order-tours-link"
            >Туры на заказ — выбрать программу <MdiIcon name="arrow-right" :size="16" class="link-arrow" aria-hidden="true" /></router-link
          >
        </section>
      </section>
      <h2 class="services-title">Все разделы</h2>
      <nav id="guide" class="service-grid" aria-label="Все разделы">
        <router-link
          v-for="service in services"
          :key="service.path"
          :to="service.path"
          :class="{
            'is-general': ['Аренда', 'Гостиницы'].includes(service.name),
          }"
          ><img
            v-if="service.image"
            :src="service.image"
            alt=""
            width="36"
            height="36"
            class="service-image"
          /><span
            v-else
            class="service-icon mdi"
            :class="`mdi-${service.icon}`"
            aria-hidden="true"
          ></span
          ><strong>{{ service.name }}</strong
          ><span>{{ service.text }}</span></router-link
        >
      </nav>
    </div>
    <Footer />
  </main>
</template>

<style scoped lang="scss">
:global(body.city-home-active .home-header) {
  top: 0;
}
@media (prefers-reduced-motion: no-preference) {
  :global(html:has(.city-home)) {
    scroll-behavior: smooth;
  }
}
.city-home {
  color: #333;
  background: #fffef4;
}
.city-hero {
  position: relative;
  isolation: isolate;
  min-height: 450px;
  background: #63bed8;
  color: white;
  border-radius: 0 0 48px 48px;
  overflow: hidden;
}
.city-photo,
.photo-shade {
  position: absolute;
  inset: 0;
  z-index: -2;
}
.city-photo {
  opacity: 0;
}
.has-photo .city-photo {
  opacity: 1;
}
.photo-shade {
  z-index: -1;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0.65), rgba(0, 0, 0, 0.12));
}
.hero-inner {
  position: relative;
  max-width: 1320px;
  margin: auto;
  padding: 120px 32px 60px;
}
h1 {
  font-size: clamp(36px, 5vw, 68px);
  letter-spacing: -0.045em;
  line-height: 1.04;
  font-weight: 900;
  margin: 0 0 24px;
  max-width: 1000px;
  color: white;
}
.hero-inner > p {
  color: white;
  font-size: 18px;
  line-height: 1.6;
  max-width: 760px;
  text-wrap: pretty;
  overflow-wrap: anywhere;
  margin-bottom: 28px;
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 16px;
}
.hero-cta,
.hero-secondary,
.all-services-link,
.reset-city,
.text-link,
.load-more-button,
.order-tours-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 999px;
  color: white;
  background: #ff6600;
  font: inherit;
  font-weight: 700;
  text-transform: none;
  text-decoration: none;
  cursor: pointer;
  transition: transform 0.28s ease;
}
.hero-cta {
  gap: 26px;
  padding: 17px 24px;
}
.link-arrow { flex: 0 0 auto; }
.link-arrow--up { transform: rotate(-45deg); }
.link-arrow--down { transform: rotate(90deg); }
.hero-cta .link-arrow { width: 24px; height: 24px; }
.reset-city, .all-services-link, .load-more-button, .order-tours-link { gap: 6px; }
.hero-secondary {
  background: #63bed8;
  padding: 20px 24px;
  font-size: 14px;
}
.all-services-link {
  background: #63bed8;
  padding: 12px 18px;
  font-size: 13px;
}
.reset-city {
  position: absolute;
  top: 88px;
  right: 32px;
  background: #63bed8;
  padding: 8px 14px;
  font-size: 12px;
}
.text-link {
  padding: 10px 18px;
  font-size: 12px;
  white-space: nowrap;
  gap: 5px;
  flex-shrink: 0;
}
.load-more-button {
  padding: 12px 22px;
  font-size: 13px;
}
.order-tours-link {
  margin-top: 20px;
  padding: 12px 22px;
  font-size: 13px;
}
:is(
  .hero-cta,
  .hero-secondary,
  .all-services-link,
  .reset-city,
  .text-link,
  .load-more-button,
  .order-tours-link
):hover {
  color: white;
  transform: scale(1.01);
}
:is(
  .hero-cta,
  .hero-secondary,
  .all-services-link,
  .reset-city,
  .text-link,
  .load-more-button,
  .order-tours-link
):active {
  transform: scale(0.97);
}
.photo-credit {
  position: absolute;
  bottom: 12px;
  right: 24px;
  max-width: 90%;
  font-size: 10px;
  color: white;
  background: rgba(0, 0, 0, 0.55);
  padding: 4px 8px;
  border-radius: 5px;
}
.photo-credit button {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: white;
  text-decoration: underline;
  cursor: pointer;
}
.photo-credit a {
  color: white;
  text-decoration: underline;
}
.page-content {
  max-width: 1320px;
  padding: 0 32px;
  margin: auto;
}
.city-content {
  padding-top: 32px;
  scroll-margin-top: 95px;
}
h2 {
  font-weight: 900;
  letter-spacing: -0.035em;
  line-height: 1.12;
  font-size: clamp(28px, 3.2vw, 44px);
  max-width: 500px;
  color: inherit;
  margin: 0;
}
.discovery-title {
  font-size: 26px;
  max-width: none;
  line-height: 1.2;
  font-weight: 800;
  letter-spacing: -0.025em;
  margin: 0 0 8px;
}
.discovery-section {
  scroll-margin-top: 100px;
  margin-bottom: 48px;
}
.discovery-section--empty-trips .section-heading {
  margin-bottom: 12px;
}
.discovery-section--empty-trips .section-heading p {
  display: none;
}
.discovery-section--empty-trips .empty-state {
  background: transparent;
  border: 0;
  padding: 0;
  font-size: 13px;
}
.discovery-section--empty-trips .order-tours-link {
  margin-top: 12px;
}
.section-heading {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  margin-bottom: 23px;
}
.section-heading p {
  color: #666;
  margin: 0;
  font-size: 13px;
  max-width: 760px;
}
.cards-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}
.card-wrap {
  position: relative;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.format-icon {
  position: absolute;
  inset: 10px auto auto 10px;
  z-index: 1;
  box-sizing: border-box;
  width: 34px;
  height: 34px;
  padding: 6px;
  border-radius: 50%;
  background: white;
  color: #111;
  pointer-events: none;
}
.card-wrap :deep(.guide-card) {
  height: auto;
  flex: 1;
}
.card-wrap :deep(.excursion-card) {
  height: 260px;
  aspect-ratio: auto;
  border-radius: 18px;
}
.card-wrap :deep(.excursion-card .information) {
  gap: 12px;
  flex-wrap: wrap;
}
.card-wrap :deep(.excursion-card .price) {
  font-size: 22px;
  white-space: nowrap;
}
.card-wrap :deep(.card),
.card-wrap :deep(.place-card) {
  width: 100%;
  height: 240px;
  border-radius: 18px;
}
.card-wrap :deep(.title) {
  font-size: 19px !important;
  line-height: 1.25 !important;
}
.empty-state {
  padding: 16px 20px;
  border: 1px solid #e0e0e0;
  background: white;
  border-radius: 16px;
}
.empty-state p {
  margin: 0;
}
.empty-state button {
  margin-top: 10px;
}
.section-more {
  margin-top: 24px;
}
.loading-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
}
.loading-grid div {
  height: 220px;
  background: #eee;
  border-radius: 18px;
}
.loading-grid > span {
  font-size: 13px;
}
.services-title {
  margin-top: 28px;
}
.service-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 12px;
  padding: 28px 0 52px;
  scroll-margin-top: 100px;
}
.service-grid a {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  color: #555;
  background: white;
  padding: 22px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 16px;
  transition: all 0.28s ease;
}
.service-grid a:hover {
  color: #555;
  border-color: #ff6600;
  transform: scale(1.02);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}
.service-grid a:active {
  transform: scale(0.98);
}
.service-image {
  width: 36px;
  height: 36px;
  object-fit: contain;
  margin-bottom: 10px;
}
.service-icon {
  font-size: 30px;
  color: #63bed8;
  margin-bottom: 10px;
}
.service-grid strong {
  font-size: 14px;
}
.service-grid a > span:last-child {
  font-size: 11px;
  line-height: 1.5;
  margin-top: 6px;
  color: #666;
}
.city-home button {
  text-transform: none;
}
.city-home button:focus-visible,
.city-home a:focus-visible {
  outline: 3px solid #ff6600;
  outline-offset: 4px;
}
@media (max-width: 1100px) {
  .service-grid {
    grid-template-columns: repeat(4, 1fr);
  }
  .cards-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .photo-shade {
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.48), rgba(0, 0, 0, 0.66));
  }
  .city-hero {
    min-height: 360px;
    border-radius: 0 0 28px 28px;
  }
  .hero-inner {
    padding: 122px 22px 38px;
  }
  .hero-inner h1 {
    font-size: 42px;
    margin-bottom: 12px;
  }
  .hero-inner > p {
    font-size: 15px;
    line-height: 1.6;
    max-width: 100%;
    margin-bottom: 16px;
  }
  .hero-actions {
    gap: 10px;
    flex-wrap: wrap;
  }
  .hero-cta {
    font-size: 12px;
    padding: 12px 17px;
    gap: 18px;
  }
  .hero-cta .link-arrow { width: 20px; height: 20px; }
  .hero-secondary {
    padding: 16px 14px;
    font-size: 12px;
  }
  .all-services-link {
    position: absolute;
    top: 88px;
    left: 22px;
    padding: 7px 12px;
    font-size: 11px;
  }
  .reset-city {
    top: 88px;
    right: 22px;
    padding: 7px 12px;
    font-size: 11px;
  }
  .city-content {
    padding-top: 26px;
  }
  .page-content {
    padding: 0 20px;
  }
  .section-heading {
    align-items: flex-start;
    gap: 12px;
  }
  .section-heading .discovery-title {
    font-size: 22px;
  }
  .section-heading p {
    font-size: 11px;
  }
  .section-heading .text-link {
    font-size: 10px;
    margin-top: 4px;
    padding: 8px 10px;
  }
  .cards-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .discovery-section {
    margin-bottom: 36px;
  }
  .card-wrap :deep(.card),
  .card-wrap :deep(.place-card) {
    height: 230px;
  }
  .loading-grid {
    grid-template-columns: 1fr;
  }
  .loading-grid div:not(:first-child) {
    display: none;
  }
  .service-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    padding: 22px 0 34px;
  }
  .service-grid a {
    padding: 16px 8px;
  }
  .service-grid strong {
    font-size: 11px;
  }
  .service-grid a > span:last-child {
    display: none;
  }
  .service-grid a.is-general > span:last-child {
    display: block;
    font-size: 10px;
    line-height: 1.4;
  }
  .service-icon {
    font-size: 28px;
    margin-bottom: 6px;
  }
  .photo-credit {
    font-size: 8px;
    right: 12px;
    bottom: 8px;
  }
}
</style>
