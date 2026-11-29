<script setup>
import { useTracks } from '../../stores/track'
import CatalogFilterDialog from '../CatalogFilterDialog.vue'
import { useDirectoryFilter } from '../../composables/useDirectoryFilter'
const emit = defineEmits(['refreshTracks'])
const store = useTracks()
const { open, draft, summary, locationSearch, possibleLocations, locationError, suggestionsLoading, apply, reset, selectLocation } = useDirectoryFilter(store, emit, 'refreshTracks', true)
</script>

<template>
  <CatalogFilterDialog v-model:open="open" title="Поиск маршрута" :summary="summary || 'Какие маршруты и где?'" :has-filters="Boolean(summary)" apply-label="Показать маршруты" :loading="store.isFetching" @apply="apply" @reset="reset">
    <section class="catalog-filter-field">
      <label for="track-search" class="catalog-filter-label">Название маршрута</label>
      <a-input id="track-search" v-model:value="draft.search" placeholder="Название маршрута" allow-clear autocomplete="off" />
    </section>
    <section class="catalog-filter-field">
      <label id="track-location-label" for="track-location" class="catalog-filter-label">Город или населённый пункт</label>
      <a-auto-complete id="track-location" v-model:value="locationSearch" :options="possibleLocations" placeholder="Начните вводить город" aria-labelledby="track-location-label" allow-clear @select="selectLocation" />
      <p v-if="suggestionsLoading" class="catalog-filter-hint" role="status">Ищем адреса…</p>
      <p v-else-if="locationError" class="catalog-filter-error" role="status">{{ locationError }}</p>
      <p v-else-if="locationSearch && !draft.location.coordinates.length" class="catalog-filter-hint">Выберите адрес из подсказок, чтобы искать поблизости.</p>
    </section>
    <section v-if="draft.location.coordinates.length" class="catalog-filter-field">
      <label for="track-radius" class="catalog-filter-label">Радиус поиска — {{ draft.locationRadius }} км</label>
      <a-slider id="track-radius" v-model:value="draft.locationRadius" :step="50" :min="0" :max="1000" :tip-formatter="value => `${value} км`" aria-label="Радиус поиска в километрах" />
      <p v-if="!draft.locationRadius" class="catalog-filter-hint">Выберите радиус, чтобы ограничить поиск рядом с городом.</p>
    </section>
    <section class="catalog-filter-field">
      <label id="track-type-label" for="track-type" class="catalog-filter-label">Тип маршрута</label>
      <a-select id="track-type" v-model:value="draft.type" aria-labelledby="track-type-label">
        <a-select-option value="">Все типы</a-select-option>
        <a-select-option v-for="type in ['пешком', 'на велосипеде', 'на автомобиле']" :key="type" :value="type">{{ type }}</a-select-option>
      </a-select>
    </section>
  </CatalogFilterDialog>
</template>
