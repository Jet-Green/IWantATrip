<script setup>
import { useGuide } from '../../stores/guide'
import CatalogFilterDialog from '../CatalogFilterDialog.vue'
import { useDirectoryFilter } from '../../composables/useDirectoryFilter'
const emit = defineEmits(['refreshGuides'])
const store = useGuide()
const { open, draft, summary, locationSearch, possibleLocations, locationError, suggestionsLoading, apply, reset, selectLocation } = useDirectoryFilter(store, emit, 'refreshGuides', false)
</script>

<template>
  <CatalogFilterDialog v-model:open="open" title="Поиск гида" :summary="summary || 'Найти гида?'" :has-filters="Boolean(summary)" apply-label="Показать гидов" :loading="store.isFetching" @apply="apply" @reset="reset">
    <section class="catalog-filter-field">
      <label for="guide-search" class="catalog-filter-label">Имя или тема экскурсии</label>
      <a-input id="guide-search" v-model:value="draft.search" placeholder="Имя или тема экскурсии" allow-clear autocomplete="off" />
    </section>
    <section class="catalog-filter-field">
      <label id="guide-location-label" for="guide-location" class="catalog-filter-label">Город или населённый пункт</label>
      <a-auto-complete id="guide-location" v-model:value="locationSearch" :options="possibleLocations" placeholder="Начните вводить город" aria-labelledby="guide-location-label" allow-clear @select="selectLocation" />
      <p v-if="suggestionsLoading" class="catalog-filter-hint" role="status">Ищем адреса…</p>
      <p v-else-if="locationError" class="catalog-filter-error" role="status">{{ locationError }}</p>
      <p v-else-if="locationSearch && !draft.location.coordinates.length" class="catalog-filter-hint">Выберите адрес из подсказок, чтобы искать поблизости.</p>
    </section>
    <section v-if="draft.location.coordinates.length" class="catalog-filter-field">
      <label for="guide-radius" class="catalog-filter-label">Радиус поиска — {{ draft.locationRadius }} км</label>
      <a-slider id="guide-radius" v-model:value="draft.locationRadius" :step="50" :min="0" :max="1000" :tip-formatter="value => `${value} км`" aria-label="Радиус поиска в километрах" />
      <p v-if="!draft.locationRadius" class="catalog-filter-hint">Выберите радиус, чтобы ограничить поиск рядом с городом.</p>
    </section>
  </CatalogFilterDialog>
</template>
