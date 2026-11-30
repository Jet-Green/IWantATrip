<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from "vue";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useShare } from "@vueuse/core";
import { useHead } from "@unhead/vue";
import { useRoute } from "vue-router";
import BackButtonAdaptive from "../components/BackButtonAdaptive.vue";
import TripGallery from "../components/trip/TripGallery.vue";
import TrackService from "../service/TrackService";
import PlaceService from "../service/PlaceService";
import { publicRichText } from "../utils/publicRichText.js";

const route = useRoute();
const trackId = computed(() =>
  typeof route.query._id === "string" ? route.query._id : "",
);
const track = ref({});
const loading = ref(true);
const loadError = ref("");
const notFound = ref(false);
const mapContainer = ref(null);
const mapSection = ref(null);
const mapError = ref("");
const mapReady = ref(false);
const routeNote = ref("");
const locationError = ref("");
const locating = ref(false);
const selected = ref(-1);
const copied = ref(false);
let version = 0;
let map = null;
let markers = [];
let userMarker = null;
let routeAbort = null;
let copyTimer = null;
const backRoute = computed(() => ({
  name: "TracksPage",
  hash: trackId.value ? `#${trackId.value}` : "",
}));
const places = computed(() =>
  Array.isArray(track.value.places) ? track.value.places : [],
);
const description = computed(() => publicRichText(track.value.description));
const endpoints = computed(() => {
  if (!places.value.length) return [];
  const first = places.value[0];
  const last = places.value[places.value.length - 1];
  const isLoop = places.value.length > 1 && first._id && first._id === last._id;
  if (isLoop || places.value.length === 1) {
    return [{ label: isLoop ? "Начало и конец" : "Остановка", place: first }];
  }
  return [
    { label: "Начало", place: first },
    { label: "Конец", place: last },
  ];
});
function coordinates(place) {
  const point = place?.location?.coordinates;
  return Array.isArray(point) &&
    point.length >= 2 &&
    point
      .slice(0, 2)
      .every((value) => typeof value === "number" && Number.isFinite(value)) &&
    Math.abs(point[0]) <= 180 &&
    Math.abs(point[1]) <= 90
    ? point.slice(0, 2)
    : null;
}
const mappedPlaces = computed(() =>
  places.value
    .map((place, index) => ({ place, index, point: coordinates(place) }))
    .filter((item) => item.point),
);
const photos = computed(() => [
  ...new Set(
    [
      ...(Array.isArray(track.value.images) ? track.value.images : []),
      ...places.value.flatMap((place) =>
        Array.isArray(place.images) ? place.images : [],
      ),
    ].filter((image) => typeof image === "string" && image.trim()),
  ),
]);
const lengthLabel = computed(() =>
  Number(track.value.length) > 0 && Number.isFinite(Number(track.value.length))
    ? `${Number(track.value.length).toLocaleString("ru-RU")} км`
    : "",
);
const durationLabel = computed(() => {
  const minutes = Math.round(Number(track.value.duration));
  if (!Number.isFinite(minutes) || minutes <= 0) return "";
  return [
    Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} ч` : "",
    minutes % 60 ? `${minutes % 60} мин` : "",
  ]
    .filter(Boolean)
    .join(" ");
});
const pointCount = computed(() => {
  const count = places.value.length;
  const word =
    count % 10 === 1 && count % 100 !== 11
      ? "остановка"
      : count % 10 >= 2 &&
          count % 10 <= 4 &&
          !(count % 100 >= 12 && count % 100 <= 14)
        ? "остановки"
        : "остановок";
  return `${count} ${word}`;
});
const link = computed(
  () => `https://gorodaivesi.ru/track?_id=${encodeURIComponent(trackId.value)}`,
);
const { isSupported, share } = useShare(
  computed(() => ({ url: link.value, title: track.value.title })),
);
async function startShare() {
  try {
    if (isSupported.value) await share();
    else {
      await navigator.clipboard.writeText(link.value);
      copied.value = true;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copied.value = false), 2500);
    }
  } catch (error) {
    if (error?.name !== "AbortError")
      locationError.value =
        "Не удалось поделиться ссылкой. Попробуйте ещё раз.";
  }
}
useHead(
  computed(() => ({
    title: track.value.title || "Маршрут",
    meta: [
      { name: "description", content: track.value.subtitle || "" },
      { property: "og:title", content: track.value.title || "Маршрут" },
      { property: "og:url", content: link.value },
      { property: "og:image", content: photos.value[0] || "" },
    ],
    link: [{ rel: "canonical", href: link.value }],
  })),
);

function destroyMap() {
  mapReady.value = false;
  routeAbort?.abort();
  markers = [];
  userMarker?.remove();
  userMarker = null;
  map?.remove();
  map = null;
}
async function loadTrack() {
  const current = ++version;
  destroyMap();
  track.value = {};
  loading.value = true;
  loadError.value = "";
  notFound.value = false;
  mapError.value = "";
  routeNote.value = "";
  locationError.value = "";
  locating.value = false;
  selected.value = -1;
  try {
    if (!trackId.value) {
      notFound.value = true;
      return;
    }
    const response = await TrackService.getById(trackId.value);
    if (current !== version) return;
    if (!response?.data?._id) {
      notFound.value = true;
      return;
    }
    const data = response.data;
    const resolved = await Promise.all(
      (Array.isArray(data.places) ? data.places : []).map(async (place) => {
        if (place && typeof place === "object") return place;
        if (typeof place !== "string") return null;
        try {
          return (
            (await PlaceService.getById(place)).data || {
              _id: place,
              unavailable: true,
            }
          );
        } catch {
          return { _id: place, unavailable: true };
        }
      }),
    );
    if (current !== version) return;
    track.value = { ...data, places: resolved.filter(Boolean) };
  } catch (error) {
    if (current !== version) return;
    if (error?.response?.status === 404) notFound.value = true;
    else
      loadError.value =
        "Не удалось загрузить маршрут. Проверьте соединение и попробуйте ещё раз.";
  } finally {
    if (current === version) {
      loading.value = false;
      await nextTick();
      if (mapContainer.value && mappedPlaces.value.length) initMap(current);
    }
  }
}
function fitMap() {
  if (!map || !mappedPlaces.value.length) return;
  const bounds = new maplibregl.LngLatBounds();
  mappedPlaces.value.forEach((item) => bounds.extend(item.point));
  map.fitBounds(bounds, { padding: 65, maxZoom: 15, duration: 600 });
}
function focusPlace(index) {
  const point = coordinates(places.value[index]);
  if (!map || !point) return;
  selected.value = index;
  mapSection.value?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  map.flyTo({ center: point, zoom: 15, duration: 700 });
  markers.forEach((item) => {
    if (item.marker.getPopup()?.isOpen()) item.marker.togglePopup();
  });
  markers.find((item) => item.index === index)?.marker.togglePopup();
}
function initMap(current) {
  try {
    const instance = new maplibregl.Map({
      container: mapContainer.value,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
          },
        },
        layers: [{ id: "osm", type: "raster", source: "osm" }],
      },
      center: mappedPlaces.value[0].point,
      zoom: 12,
      attributionControl: false,
    });
    map = instance;
    mapReady.value = true;
    instance.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    instance.addControl(new maplibregl.AttributionControl({ compact: false }));
    mappedPlaces.value.forEach(({ place, index, point }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "track-marker";
      button.textContent = index + 1;
      button.setAttribute(
        "aria-label",
        `${index + 1}. ${place.name || "Остановка"}`,
      );
      button.addEventListener("click", () => (selected.value = index));
      const content = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = place.name || `Остановка ${index + 1}`;
      content.append(title);
      if (place._id && !place.unavailable) {
        const anchor = document.createElement("a");
        anchor.href = `/place?_id=${encodeURIComponent(place._id)}`;
        anchor.textContent = "Открыть место";
        content.append(anchor);
      }
      const marker = new maplibregl.Marker({ element: button })
        .setLngLat(point)
        .setPopup(new maplibregl.Popup({ offset: 22 }).setDOMContent(content))
        .addTo(instance);
      markers.push({ marker, index });
    });
    fitMap();
    instance.on("error", () => {
      if (current === version)
        mapError.value =
          "Карта загружается не полностью. Места по-прежнему можно открыть в списке.";
    });
    instance.on("load", () => buildRoute(instance, current));
  } catch {
    mapError.value =
      "Не удалось открыть интерактивную карту в этом браузере. Откройте место из списка или внешнюю карту.";
  }
}
async function buildRoute(instance, current) {
  if (mappedPlaces.value.length < 2) return;
  if (mappedPlaces.value.length !== places.value.length) {
    routeNote.value =
      "У части остановок нет координат. На карте показаны доступные точки.";
    return;
  }
  const profile =
    track.value.type === "на автомобиле"
      ? ["car", "driving"]
      : track.value.type === "на велосипеде"
        ? ["bike", "bicycle"]
        : ["foot", "foot"];
  const controller = new AbortController();
  routeAbort = controller;
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(
      `https://routing.openstreetmap.de/routed-${profile[0]}/route/v1/${profile[1]}/${mappedPlaces.value.map((item) => item.point.join(",")).join(";")}?overview=full&geometries=geojson`,
      { signal: controller.signal },
    );
    if (!response.ok) throw new Error("routing");
    const result = await response.json();
    if (current !== version || map !== instance) return;
    const geometry = result.routes?.[0]?.geometry;
    if (!geometry) throw new Error("geometry");
    instance.addSource("track-route", {
      type: "geojson",
      data: { type: "Feature", properties: {}, geometry },
    });
    instance.addLayer({
      id: "track-route-line",
      type: "line",
      source: "track-route",
      paint: { "line-width": 4, "line-color": "#ff6600", "line-opacity": 0.85 },
    });
    routeNote.value =
      "Линия пути рассчитана по OpenStreetMap. Учитывайте условия на месте.";
  } catch {
    if (current === version)
      routeNote.value =
        "Линию пути не удалось построить. Остановки отмечены на карте в порядке маршрута.";
  } finally {
    clearTimeout(timeout);
  }
}
function getUserLocation() {
  if (!map || locating.value) return;
  locationError.value = "";
  if (!navigator.geolocation) {
    locationError.value = "Геолокация не поддерживается вашим браузером";
    return;
  }
  locating.value = true;
  const current = version;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (current !== version || !map) return;
      locating.value = false;
      userMarker?.remove();
      const point = [position.coords.longitude, position.coords.latitude];
      userMarker = new maplibregl.Marker({ color: "#5b7320" })
        .setLngLat(point)
        .setPopup(new maplibregl.Popup().setText("Вы здесь"))
        .addTo(map);
      map.flyTo({ center: point, zoom: 15 });
    },
    (error) => {
      if (current !== version) return;
      locating.value = false;
      locationError.value =
        error.code === 1
          ? "Доступ к геолокации запрещён. Разрешите его в настройках браузера и попробуйте снова."
          : error.code === 3
            ? "Время ожидания геолокации истекло. Попробуйте ещё раз."
            : "Не удалось определить местоположение. Попробуйте ещё раз.";
    },
    { timeout: 10000, maximumAge: 60000 },
  );
}
watch(trackId, loadTrack, { immediate: true });
onBeforeUnmount(() => {
  ++version;
  destroyMap();
  clearTimeout(copyTimer);
});
</script>

<template>
  <main class="track-detail">
    <BackButtonAdaptive :backRoute="backRoute" />
    <div v-if="loading" class="track-detail__state" role="status">
      <a-spin size="large" /><span>Загружаем маршрут…</span>
    </div>
    <div v-else-if="loadError" class="track-detail__state" role="alert">
      <h1>Маршрут пока недоступен</h1>
      <p>{{ loadError }}</p>
      <a-button @click="loadTrack">Попробовать снова</a-button>
    </div>
    <div v-else-if="notFound" class="track-detail__state">
      <h1>Маршрут не найден</h1>
      <p>Возможно, он был удалён или ссылка изменилась.</p>
      <RouterLink to="/tracks-list">К списку маршрутов</RouterLink>
    </div>
    <template v-else>
      <header class="track-detail__header">
        <div>
          <div class="track-detail__facts">
            <span v-if="track.type">{{ track.type }}</span
            ><span>{{ pointCount }}</span
            ><span v-if="lengthLabel">{{ lengthLabel }}</span
            ><span v-if="durationLabel">{{ durationLabel }}</span>
          </div>
          <h1>{{ track.title || "Маршрут" }}</h1>
          <p v-if="track.subtitle" class="track-detail__subtitle">
            {{ track.subtitle }}
          </p>
        </div>
        <button
          type="button"
          class="track-detail__share"
          :aria-label="copied ? 'Ссылка скопирована' : 'Поделиться маршрутом'"
          @click="startShare"
        >
          <MdiIcon name="share-variant-outline" size="21px" /><span>{{
            copied ? "Ссылка скопирована" : "Поделиться"
          }}</span>
        </button>
      </header>
      <div v-if="photos.length" class="track-detail__intro">
        <TripGallery
          :images="photos"
          :name="track.title"
          subject="мест маршрута"
        />
        <div class="track-detail__intro-text">
          <h2>О маршруте</h2>
          <div
            v-if="description"
            class="track-detail__prose"
            v-html="description"
          ></div>
          <p v-else class="track-detail__muted">
            Познакомьтесь с остановками маршрута и выберите место, о котором
            хотите узнать больше.
          </p>
          <dl v-if="endpoints.length" class="track-detail__endpoints">
            <div v-for="endpoint in endpoints" :key="endpoint.label">
              <dt>{{ endpoint.label }}</dt>
              <dd>
                <RouterLink
                  v-if="endpoint.place._id && !endpoint.place.unavailable"
                  :to="{ path: '/place', query: { _id: endpoint.place._id } }"
                  >{{
                    endpoint.place.name || "Название не указано"
                  }}</RouterLink
                ><span v-else>{{
                  endpoint.place.name || "Место временно недоступно"
                }}</span>
              </dd>
            </div>
          </dl>
          <a href="#track-stops" class="track-detail__jump"
            >К остановкам и карте <MdiIcon name="arrow-down" size="20px"
          /></a>
        </div>
      </div>
      <section v-else-if="description" class="track-detail__description">
        <div class="track-detail__prose" v-html="description"></div>
      </section>
      <div class="track-detail__journey">
        <section id="track-stops" class="track-detail__stops">
          <h2>Остановки маршрута</h2>
          <p class="track-detail__muted">
            Остановки показаны по порядку. Откройте место, чтобы узнать больше.
          </p>
          <ol v-if="places.length" class="track-detail__list">
            <li
              v-for="(place, index) in places"
              :key="`${place._id || 'stop'}-${index}`"
              :class="{ 'is-selected': selected === index }"
            >
              <span class="track-detail__number" aria-hidden="true">{{
                index + 1
              }}</span>
              <div class="track-detail__stop">
                <RouterLink
                  v-if="place._id && !place.unavailable"
                  :to="{ path: '/place', query: { _id: place._id } }"
                  class="track-detail__place"
                  >{{ place.name || `Остановка ${index + 1}`
                  }}<MdiIcon name="arrow-top-right" size="19px" /></RouterLink
                ><strong v-else>{{
                  place.name || "Место временно недоступно"
                }}</strong>
                <p
                  v-if="place.location?.name || place.address"
                  class="track-detail__address"
                >
                  {{ place.location?.name || place.address }}
                </p>
                <div class="track-detail__stop-actions">
                  <button
                    v-if="coordinates(place)"
                    type="button"
                    :disabled="!mapReady"
                    @click="focusPlace(index)"
                  >
                    На карте</button
                  ><span v-else class="track-detail__muted"
                    >Координаты не указаны</span
                  >
                </div>
              </div>
            </li>
          </ol>
          <p v-else class="track-detail__empty">Остановки пока не добавлены.</p>
        </section>
        <section
          ref="mapSection"
          class="track-detail__map-section"
          aria-label="Карта маршрута"
        >
          <div class="track-detail__map-heading">
            <h2>Маршрут на карте</h2>
            <button
              v-if="mappedPlaces.length"
              type="button"
              :disabled="!mapReady"
              @click="fitMap"
            >
              Все точки
            </button>
          </div>
          <div v-if="mappedPlaces.length" class="track-detail__map-wrap">
            <div
              ref="mapContainer"
              class="track-detail__map"
              aria-label="Интерактивная карта остановок"
            ></div>
            <button
              type="button"
              class="track-detail__location"
              :disabled="locating || !mapReady"
              @click="getUserLocation"
            >
              <MdiIcon name="crosshairs-gps" size="19px" />{{
                locating ? "Определяем…" : "Где я?"
              }}
            </button>
          </div>
          <div v-else class="track-detail__empty">
            Координаты остановок пока не добавлены. Места можно открыть в
            списке.
          </div>
          <p v-if="mapError" class="track-detail__notice" role="status">
            {{ mapError }}
          </p>
          <p v-if="locationError" class="track-detail__notice" role="alert">
            {{ locationError }}
          </p>
          <p v-if="routeNote" class="track-detail__map-note">{{ routeNote }}</p>
          <a
            v-if="mappedPlaces.length"
            :href="`https://www.openstreetmap.org/?mlat=${mappedPlaces[0].point[1]}&mlon=${mappedPlaces[0].point[0]}#map=14/${mappedPlaces[0].point[1]}/${mappedPlaces[0].point[0]}`"
            target="_blank"
            rel="noopener noreferrer"
            class="track-detail__external"
            >Открыть в OpenStreetMap ↗</a
          >
        </section>
      </div>
    </template>
  </main>
</template>

<style scoped>
.track-detail {
  max-width: 1240px;
  width: calc(100% - 80px);
  margin: 0 auto 72px;
  color: #434343;
}
.track-detail__state {
  min-height: 45vh;
  padding: 45px 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}
.track-detail__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 28px;
  margin: 22px 0 30px;
}
.track-detail h1 {
  margin: 12px 0 0;
  font-size: clamp(30px, 3.4vw, 44px);
  line-height: 1.17;
  font-weight: 600;
  color: #434343;
  overflow-wrap: anywhere;
}
.track-detail h2 {
  margin: 0 0 16px;
  font-size: 24px;
  line-height: 1.3;
  font-weight: 500;
}
.track-detail__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  font-size: 14px;
  color: #687579;
}
.track-detail__facts span + span::before {
  content: "·";
  margin-right: 18px;
  color: #a2adaf;
}
.track-detail__subtitle {
  margin: 16px 0 0;
  font-size: 18px;
  line-height: 1.65;
  color: #687579;
  max-width: 860px;
  overflow-wrap: anywhere;
}
.track-detail button {
  font: inherit;
  cursor: pointer;
}
.track-detail button:disabled {
  cursor: default;
  opacity: 0.55;
}
.track-detail__share {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-shrink: 0;
  padding: 8px 0;
  background: none;
  border: 0;
  color: #53656b;
}
.track-detail__intro {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 40px;
  align-items: center;
  margin-bottom: 48px;
}
.track-detail__intro-text {
  padding: 8px 0;
  min-width: 0;
}
.track-detail__description {
  max-width: 900px;
  margin: 0 0 36px;
}
.track-detail__prose {
  font-size: 16px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.track-detail__prose :deep(img) {
  max-width: 100%;
  height: auto;
}
.track-detail__prose :deep(p:last-child) {
  margin-bottom: 0;
}
.track-detail__endpoints {
  margin: 26px 0 0;
  display: grid;
  gap: 20px;
}
.track-detail__endpoints dt {
  color: #778086;
  font-size: 13px;
  line-height: 1.5;
  margin-bottom: 6px;
}
.track-detail__endpoints dd {
  margin: 0;
  font-size: 17px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.track-detail__endpoints a {
  color: #434343;
}
.track-detail__endpoints a:hover {
  color: #d35600;
}
.track-detail__jump {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 28px;
  padding: 14px 22px;
  border-radius: 24px;
  background: #ff6600;
  color: white;
  font-size: 14px;
  line-height: 1.5;
  font-weight: 600;
}
.track-detail__jump:hover {
  background: #e85d00;
  color: white;
}
.track-detail__journey {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr);
  gap: 50px;
  padding-top: 32px;
  border-top: 1px solid #e7ebed;
  align-items: start;
}
.track-detail__muted {
  color: #778086;
  line-height: 1.7;
  font-size: 14px;
}
.track-detail__stops {
  scroll-margin-top: 100px;
  min-width: 0;
}
.track-detail__list {
  list-style: none;
  margin: 28px 0 0;
  padding: 0;
}
.track-detail__list li {
  display: flex;
  gap: 18px;
  position: relative;
  padding: 0 0 26px;
}
.track-detail__list li:not(:last-child)::before {
  content: "";
  position: absolute;
  left: 17px;
  top: 38px;
  bottom: 4px;
  width: 1px;
  background: #dce4e4;
}
.track-detail__number {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px solid #cbd8da;
  border-radius: 50%;
  color: #536f76;
  background: white;
  font-size: 14px;
  font-weight: 500;
}
.is-selected .track-detail__number {
  border-color: #ff6600;
  color: #c75000;
  background: #fff6ee;
}
.track-detail__stop {
  min-width: 0;
  flex: 1;
  padding-top: 4px;
}
.track-detail__place {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  color: #434343;
  font-size: 17px;
  line-height: 1.6;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.track-detail__place:hover {
  color: #d35600;
}
.track-detail__place :deep(svg) {
  flex-shrink: 0;
}
.track-detail__address {
  font-size: 13px;
  line-height: 1.6;
  color: #778086;
  margin: 5px 0 0;
  overflow-wrap: anywhere;
}
.track-detail__stop-actions {
  margin-top: 9px;
}
.track-detail__stop-actions button,
.track-detail__map-heading button {
  padding: 0;
  background: none;
  border: none;
  color: #536f76;
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.track-detail__map-section {
  position: sticky;
  top: 100px;
  min-width: 0;
  scroll-margin-top: 100px;
}
.track-detail__map-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 6px;
}
.track-detail__map-heading h2 {
  font-size: 21px;
}
.track-detail__map-heading button {
  white-space: nowrap;
}
.track-detail__map-wrap {
  height: 465px;
  position: relative;
  border-radius: 32px 16px 32px 16px;
  overflow: hidden;
  background: #edf1ed;
}
.track-detail__map {
  height: 100%;
  width: 100%;
}
.track-detail__location {
  position: absolute;
  top: 14px;
  left: 14px;
  display: flex;
  align-items: center;
  gap: 7px;
  background: white;
  border: 1px solid #d9e1df;
  border-radius: 12px;
  padding: 11px 14px;
  color: #434343;
  font-size: 13px !important;
  box-shadow: 0 2px 8px #0000000d;
}
.track-detail__map-note {
  font-size: 12px;
  line-height: 1.65;
  color: #778086;
  margin: 12px 0 6px;
}
.track-detail__notice {
  padding: 12px 0;
  font-size: 14px;
  color: #915222;
  margin: 0;
  line-height: 1.6;
}
.track-detail__external {
  display: inline-block;
  margin-top: 6px;
  font-size: 12px;
  color: #536f76;
}
.track-detail__empty {
  padding: 30px 0;
  color: #778086;
  line-height: 1.7;
}
.track-detail :is(button, a):focus-visible {
  outline: 3px solid #ff6600;
  outline-offset: 4px;
}
:deep(.track-marker) {
  width: 32px;
  height: 32px;
  border: 2px solid white;
  border-radius: 50%;
  background: #219fcf;
  color: white;
  font:
    600 14px "Montserrat",
    sans-serif;
  cursor: pointer;
  box-shadow: 0 1px 6px #0003;
}
:deep(.track-marker:focus-visible) {
  outline: 3px solid #ff6600;
  outline-offset: 3px;
}
:deep(.maplibregl-popup-content) {
  padding: 14px;
  border-radius: 12px;
  max-width: 240px;
  overflow-wrap: anywhere;
}
:deep(.maplibregl-popup-content strong),
:deep(.maplibregl-popup-content a) {
  display: block;
  margin: 0 8px 8px 0;
}
:deep(.maplibregl-ctrl-attrib) {
  font-size: 10px;
}
@media (max-width: 900px) {
  .track-detail {
    width: calc(100% - 48px);
  }
  .track-detail__journey {
    gap: 30px;
  }
  .track-detail__intro {
    gap: 28px;
  }
}
@media (max-width: 700px) {
  .track-detail {
    width: calc(100% - 32px);
    margin-bottom: 40px;
  }
  .track-detail__header {
    gap: 12px;
    margin: 16px 0 24px;
  }
  .track-detail h1 {
    font-size: 30px;
  }
  .track-detail__subtitle {
    font-size: 16px;
    margin-top: 12px;
  }
  .track-detail__share span {
    display: none;
  }
  .track-detail__facts {
    gap: 6px 12px;
    font-size: 12px;
  }
  .track-detail__facts span + span::before {
    margin-right: 12px;
  }
  .track-detail__intro,
  .track-detail__journey {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }
  .track-detail__intro {
    margin-bottom: 28px;
  }
  .track-detail__journey {
    padding-top: 26px;
  }
  .track-detail__map-section {
    position: static;
  }
  .track-detail__map-wrap {
    height: 380px;
    border-radius: 24px 12px 24px 12px;
  }
  .track-detail__map-heading h2 {
    font-size: 20px;
  }
  .track-detail__list {
    margin-top: 22px;
  }
  .track-detail__place {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .track-detail {
    scroll-behavior: auto;
  }
}
</style>
