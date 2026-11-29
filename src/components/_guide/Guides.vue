<script setup>
import { ref, onMounted, reactive, nextTick } from 'vue'
import BackButtonAdaptive from "../BackButtonAdaptive.vue";
import GuideFilter from "./GuideFilter.vue";
import GuideCard from "./guides/GuideCard.vue";

import { useRouter, useRoute } from 'vue-router';
import { useGuide } from "../../stores/guide";

const router = useRouter()
const route = useRoute();
let guideStore = useGuide()
let query = reactive({
  isModerated: true,
  isRejected: false,
  isHidden: false,
})
const backRoute = { name: 'Landing', hash: '#guide' };
let showMoreButton = ref(true)
let page = 1
let isLoading = ref(false)

const isLoadingMore = ref(false)
let reloadRequested = false
const loadMoreError = ref(false)
const loadError = ref('')
let moreGuides = async () => {
  if (isLoading.value || isLoadingMore.value) return
  isLoadingMore.value = true
  loadMoreError.value = true
  loadError.value = ''
  try {
    const previousLength = guideStore.guides.length
    const res = await guideStore.getGuides(page + 1, query)
    if (!res) throw new Error('Load failed')
    page++
    showMoreButton.value = res.length - previousLength >= 20
  } catch {
    loadError.value = 'Не удалось загрузить гидов. Попробуйте ещё раз.'
  } finally {
    isLoadingMore.value = false
    if (reloadRequested) { reloadRequested = false; refreshGuides() }
  }
}
let refreshGuides = async () => {
  if (isLoading.value || isLoadingMore.value) { reloadRequested = true; return }
  isLoading.value = true
  loadMoreError.value = false
  loadError.value = ''
  Object.assign(query, guideStore.filter)
  page = 1
  try {
    const result = await guideStore.getGuides(page, query)
    if (!result) throw new Error('Load failed')
    showMoreButton.value = result.length >= 20
  } catch {
    loadError.value = 'Не удалось загрузить гидов. Попробуйте ещё раз.'
    showMoreButton.value = false
  } finally {
    isLoading.value = false
    if (reloadRequested) { reloadRequested = false; refreshGuides() }
  }
}
onMounted(async () => {
  await refreshGuides()
  if (route.hash) {
    let id = route.hash.slice(1)
    await nextTick()
    document.getElementById(id)?.scrollIntoView()

  }

})

</script>
<template>
  <div style="overflow-x: hidden; margin-bottom: 48px;" id="top">
    <a-row type="flex" justify="center">
      <a-col :xs="22" :md="20" :xl="18">
        <BackButtonAdaptive :backRoute="backRoute" />

        <h2 class="title">Гиды</h2>
        <GuideFilter @refreshGuides=refreshGuides />

        <a-spin v-if="isLoading" size="large" style="display: flex; justify-content: center; margin: 40px 0;" />

        <div v-if="loadError" role="alert">
          <p>{{ loadError }}</p><a-button @click="loadMoreError ? moreGuides() : refreshGuides()">Повторить</a-button>
        </div>
        <a-row v-if="!isLoading && (!loadError || loadMoreError)" :gutter="[12, 16]">
          <a-col :span="24" :lg="6" v-for="guide in guideStore.guides" :key="guide._id">
            <GuideCard :id="guide._id" :guide="guide" withButton />
          </a-col>
        </a-row>

        <a-row v-if="!guideStore.guides.length && !isLoading && !loadError">
          <a-col :span="24">
            <h3 style="text-align: center;">Гиды не найдены!</h3>
          </a-col>
        </a-row>

        <div class="d-flex justify-center ma-16" v-if="showMoreButton && !isLoading">
          <a-button type="primary" :loading="isLoadingMore" @click="moreGuides" style="border-radius: 100px;">Загрузить еще</a-button>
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
