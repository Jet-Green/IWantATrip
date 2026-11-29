<script setup>
import BackButtonAdaptive from "../BackButtonAdaptive.vue";
import TrackCard from "./TrackCard.vue";
import { onMounted, ref } from "vue"

import { useRouter } from 'vue-router';
import { useRoute } from 'vue-router';
import { useTracks } from "../../stores/track";
import TrackFilter from "./TrackFilter.vue";

const backRoute = { name: 'Landing', hash: '#guide' };
const router = useRouter()
const route = useRoute();
const trackStore = useTracks()

// search stored in trackStore.filter.search
const isLoading = ref(false);
const showMoreButton = ref(true);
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

const loadTracks = async () => {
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
    const result = await trackStore.getAll(1, filter);
    if (!result) throw new Error("Load failed");
    if (trackStore.tracks.length < 20) {
      showMoreButton.value = false;
    } else {
      showMoreButton.value = true;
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
    const previousLength = trackStore.tracks.length;
    const res = await trackStore.getAll(page + 1, {
      ...trackStore.filter, isActive: true, isModeration: true, isRejected: false, isHidden: false, conditions: conditions()
    });
    if (!res) throw new Error('Load failed');
    page++;
    showMoreButton.value = res.length - previousLength >= 20;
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
  await loadTracks();

  if (trackStore.tracks.length < 20) {
    showMoreButton.value = false;
  }

  if (route.hash) {
    let id = route.hash.slice(1)
    document.getElementById(id)?.scrollIntoView()
    window.scrollBy(0, -100);
  }
});

</script>
<template>
  <div>
    <a-row type="flex" justify="center">
      <a-col :xs="22" :md="20" :xl="18">
        <BackButtonAdaptive :backRoute="backRoute" />

        <h2 class="title">Маршруты</h2>
        <TrackFilter @refreshTracks="loadTracks" />

        <a-spin v-if="isLoading" size="large" style="display: flex; justify-content: center; margin: 40px 0;" />

        <div v-if="loadError" role="alert" class="catalog-load-error">
          <p>{{ loadError }}</p><a-button @click="loadMoreError ? moreTracks() : loadTracks()">Повторить</a-button>
        </div>
        <a-row v-if="!isLoading && (!loadError || loadMoreError)" :gutter="[12, 16]">
          <a-col :span="24" :sm="12" :lg="8" :xl="6" v-for="track of trackStore.tracks" :key="track._id">
            <TrackCard :track="track" @click="router.push(`/track?_id=${track._id}`)" :id="track._id" />
          </a-col>
        </a-row>

        <a-row v-if="!trackStore.tracks.length && !isLoading && !loadError">
          <a-col :span="24">
            <h3 style="text-align: center;">Маршруты не найдены!</h3>
          </a-col>
        </a-row>

        <div class="justify-center d-flex ma-16" @click="moreTracks()" v-if="showMoreButton && !isLoading">
          <a-button :loading="isLoadingMore">Ещё</a-button>
        </div>
      </a-col>
    </a-row>
  </div>
</template>

<style scoped>
.title {
  font-weight: 900;
}
</style>
