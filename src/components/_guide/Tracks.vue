<script setup>
import '../../assets/styles/public-actions.css'
import BackButtonAdaptive from "../BackButtonAdaptive.vue";
import TrackCard from "./TrackCard.vue";
import { onMounted, ref, nextTick } from "vue"

import { useRoute } from 'vue-router';
import { useTracks } from "../../stores/track";
import TrackFilter from "./TrackFilter.vue";
import TrackService from "../../service/TrackService";

const backRoute = { name: 'Landing', hash: '#guide' };
const route = useRoute();
const trackStore = useTracks()

// search stored in trackStore.filter.search
const isLoading = ref(false);
const showMoreButton = ref(false);
let page = 1;
let reloadRequested = false
const loadMoreError = ref(false)
const loadError = ref('');
const isLoadingMore = ref(false);

const conditions = () => {
  const c = {}
  if (trackStore.filter.location?.coordinates?.length) {
    c.location = trackStore.filter.location
  }
  if (trackStore.filter.locationRadius) {
    c.locationRadius = trackStore.filter.locationRadius
  }
  return Object.keys(c).length ? c : undefined
}

// The API returns page metadata; the shared store action only returns merged cards.
async function fetchPage(number, filter) {
  trackStore.isFetching = true
  try {
    const { data } = await TrackService.getAll(number, filter)
    if (!Array.isArray(data?.tracks)) throw new Error('Invalid tracks response')
    const previous = number === 1 ? [] : trackStore.tracks
    trackStore.tracks = [...new Map([...previous, ...data.tracks].map(track => [track._id, track])).values()]
    showMoreButton.value = data.tracks.length > 0 && (Number.isFinite(Number(data.pages)) ? number < Number(data.pages) : data.tracks.length >= 20)
    return data
  } finally { trackStore.isFetching = false }
}

const loadTracks = async (restoreId = '') => {
  if (isLoading.value || isLoadingMore.value) { reloadRequested = true; return }
  isLoading.value = true;
  loadMoreError.value = false;
  loadError.value = "";
  page = 1;
  const filter = {
    search: trackStore.filter.search,
    type: trackStore.filter.type,
    isActive: true,
    isModeration: true,
    isRejected: false,
    isHidden: false,
    conditions: conditions()
  };
  try {
    await fetchPage(1, filter)
    while (restoreId && showMoreButton.value && !trackStore.tracks.some(track => track._id === restoreId)) {
      await fetchPage(page + 1, filter)
      page++
    }
  } catch (error) {
    loadError.value = 'Не удалось загрузить маршруты. Попробуйте ещё раз.';
    showMoreButton.value = false;
  } finally {
    isLoading.value = false;
    if (reloadRequested) { reloadRequested = false; loadTracks() }
  }
};

const moreTracks = async () => {
  if (isLoading.value || isLoadingMore.value) return;
  isLoadingMore.value = true;
  loadMoreError.value = true
  loadError.value = '';
  try {
    await fetchPage(page + 1, {
      ...trackStore.filter, isActive: true, isModeration: true, isRejected: false, isHidden: false, conditions: conditions()
    });
    page++;
  } catch {
    loadError.value = 'Не удалось загрузить маршруты. Попробуйте ещё раз.';
  } finally {
    isLoadingMore.value = false;
    if (reloadRequested) { reloadRequested = false; loadTracks() }
  }
};

onMounted(async () => {
  if (route.query.search) {
    trackStore.filter.search = route.query.search;
  }
  await loadTracks(route.hash.slice(1));
  await nextTick();

  if (route.hash) {
    let id = route.hash.slice(1)
    document.getElementById(id)?.scrollIntoView()
  }
});

</script>
<template>
  <div class="route-directory">
    <a-row type="flex" justify="center">
      <a-col :xs="22" :md="20" :xl="18">
        <BackButtonAdaptive :backRoute="backRoute" />

        <h1 class="title">Маршруты</h1>
        <TrackFilter @refreshTracks="loadTracks" />

        <a-spin v-if="isLoading" size="large" style="display: flex; justify-content: center; margin: 40px 0;" />

        <div v-if="loadError" role="alert" class="catalog-load-error">
          <p>{{ loadError }}</p><a-button class="public-action" @click="loadMoreError ? moreTracks() : loadTracks()">Повторить</a-button>
        </div>
        <div v-if="!isLoading && (!loadError || loadMoreError)" class="route-directory__grid">
          <TrackCard v-for="track of trackStore.tracks" :key="track._id" :track="track" variant="catalog" :id="track._id" />
        </div>

        <a-row v-if="!trackStore.tracks.length && !isLoading && !loadError">
          <a-col :span="24">
            <h3 style="text-align: center;">Маршруты не найдены!</h3>
          </a-col>
        </a-row>

        <div class="justify-center d-flex ma-16" v-if="showMoreButton && !isLoading">
          <a-button class="public-action" :loading="isLoadingMore" :disabled="isLoadingMore" @click="moreTracks">Показать ещё маршруты</a-button>
        </div>
      </a-col>
    </a-row>
  </div>
</template>

<style scoped>
.title { font-size: clamp(30px, 3.4vw, 44px); font-weight: 600; line-height: 1.2; color: #434343; margin: 24px 0 20px; }
.route-directory { margin-bottom: 64px; }
.route-directory__grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 34px 26px; margin-top: 30px; }
.route-directory__grid > :deep(a) { scroll-margin-top: 110px; }
.catalog-load-error { padding: 24px 0; }
@media (max-width: 1000px) { .route-directory__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .route-directory__grid { grid-template-columns: minmax(0, 1fr); gap: 28px; margin-top: 24px; } .title { margin-top: 18px; } }
</style>
