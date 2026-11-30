<script setup>
import { computed, ref, watch } from 'vue'
const props = defineProps({ images: { type: Array, default: () => [] }, name: { type: String, default: '' }, subject: { type: String, default: 'тура' } })
const photos = computed(() => (props.images || []).filter(image => typeof image === 'string' && image.trim()))
const current = ref(0)
const failed = ref({})
const viewer = ref(null)
watch(photos, () => { current.value = 0; failed.value = {} })
function move(direction) { current.value = (current.value + direction + photos.value.length) % photos.value.length }
function open() { viewer.value?.showModal() }
function keys(event) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1) }
    if (event.key === 'ArrowRight') { event.preventDefault(); move(1) }
}
</script>

<template>
    <section class="trip-gallery" :aria-label="`Фотографии ${subject}`" @keydown="keys">
        <div class="trip-gallery__stage">
            <button v-if="photos.length && !failed[current]" class="trip-gallery__photo" type="button" @click="open" aria-label="Открыть фотографию крупнее">
                <img :src="photos[current]" :alt="`${name}. Фото ${current + 1}`" @error="failed[current] = true" />
                <span class="trip-gallery__enlarge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5h5v5M19 5l-6 6M10 19H5v-5m0 5 6-6"/></svg>
                </span>
            </button>
            <div v-else class="trip-gallery__empty">
                <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><rect x="7" y="11" width="42" height="34" rx="8" stroke="currentColor" stroke-width="2"/><path d="m9 37 12-12 10 10 6-6 11 11" stroke="currentColor" stroke-width="2"/><circle cx="37" cy="21" r="4" stroke="currentColor" stroke-width="2"/></svg>
                <span>{{ photos.length ? 'Фотография недоступна' : 'Фотографии появятся позже' }}</span>
            </div>
            <template v-if="photos.length > 1">
                <button type="button" class="trip-gallery__arrow trip-gallery__arrow--prev" aria-label="Предыдущее фото" @click="move(-1)">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>
                </button>
                <button type="button" class="trip-gallery__arrow trip-gallery__arrow--next" aria-label="Следующее фото" @click="move(1)">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>
                </button>
                <span class="trip-gallery__counter" aria-live="polite">{{ current + 1 }} / {{ photos.length }}</span>
            </template>
        </div>
        <div v-if="photos.length > 1" class="trip-gallery__thumbnails" aria-label="Выбрать фотографию">
            <button v-for="(photo, index) in photos" :key="`${photo}-${index}`" type="button" :class="{ selected: index === current }" :aria-label="`Фото ${index + 1}`" :aria-pressed="index === current" @click="current = index">
                <img :src="photo" alt="" loading="lazy" />
            </button>
        </div>
        <dialog ref="viewer" class="trip-gallery__viewer" :aria-label="`Просмотр фотографий ${subject}`" @click="event => { if (event.target === viewer) viewer.close() }">
            <div class="trip-gallery__viewer-content">
                <button class="trip-gallery__close" type="button" autofocus @click="viewer.close()" aria-label="Закрыть фотографию">×</button>
                <img v-if="photos.length && !failed[current]" :src="photos[current]" :alt="`${name}. Фото ${current + 1}`" @error="failed[current] = true" />
                <p v-else class="trip-gallery__viewer-error">Фотография недоступна. Выберите другое фото.</p>
                <div v-if="photos.length > 1" class="trip-gallery__viewer-nav">
                    <button type="button" @click="move(-1)" aria-label="Предыдущее фото">←</button>
                    <span aria-live="polite">{{ current + 1 }} / {{ photos.length }}</span>
                    <button type="button" @click="move(1)" aria-label="Следующее фото">→</button>
                </div>
            </div>
        </dialog>
    </section>
</template>

<style scoped>
.trip-gallery { width: 100%; }
.trip-gallery button { font: inherit; cursor: pointer; }
.trip-gallery button:focus-visible { outline: 3px solid #ff6600; outline-offset: 3px; }
.trip-gallery__stage { position: relative; overflow: hidden; border-radius: 24px; background: #f5f5f5; aspect-ratio: 3 / 2; }
.trip-gallery__photo { position: absolute; inset: 0; display: block; width: 100%; height: 100%; padding: 0; border: 0; background: transparent; cursor: zoom-in; }
.trip-gallery__photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.trip-gallery__photo:focus-visible { outline-offset: -4px; }
.trip-gallery__photo:focus-visible img { outline: 3px solid #ff6600; outline-offset: -4px; }
.trip-gallery__enlarge, .trip-gallery__arrow { position: absolute; display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: rgba(255,255,255,.94); color: #262626; box-shadow: 0 1px 4px rgba(0,0,0,.16); }
.trip-gallery__enlarge { right: 12px; top: 12px; width: 36px; height: 36px; }
.trip-gallery__arrow { top: 50%; transform: translateY(-50%); width: 40px; height: 40px; }
.trip-gallery__arrow--prev { left: 12px; }
.trip-gallery__arrow--next { right: 12px; }
.trip-gallery__counter { position: absolute; bottom: 12px; right: 12px; border-radius: 20px; padding: 3px 10px; background: rgba(0,0,0,.68); color: white; font-size: 13px; font-variant-numeric: tabular-nums; pointer-events: none; }
.trip-gallery__thumbnails { display: flex; gap: 8px; overflow-x: auto; padding: 8px 0 4px; }
.trip-gallery__thumbnails button:focus-visible { outline-offset: -3px; }
.trip-gallery__thumbnails button { flex: 0 0 68px; height: 52px; padding: 2px; border: 2px solid transparent; border-radius: 12px; background: #fff; overflow: hidden; }
.trip-gallery__thumbnails button.selected { border-color: #ff6600; }
.trip-gallery__thumbnails img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; display: block; }
.trip-gallery__viewer-error { padding: 80px 20px; text-align: center; }
.trip-gallery__empty { background: #edf5f7; border-radius: 24px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; height: 100%; color: #527481; font-size: 15px; }
.trip-gallery__viewer { border: 0; border-radius: 20px; padding: 0; background: #edf5f7; width: min(1120px, 94vw); max-width: 94vw; max-height: 94dvh; }
.trip-gallery__viewer::backdrop { background: #15282de0; }
.trip-gallery__viewer-content { padding: 54px 20px 20px; position: relative; }
.trip-gallery__viewer-content > img { display: block; width: 100%; height: min(70dvh, 800px); object-fit: contain; }
.trip-gallery__close { position: absolute; right: 12px; top: 10px; width: 36px; height: 36px; border-radius: 50%; background: #fff; border: 0; font-size: 28px !important; }
.trip-gallery__viewer-nav { display: flex; justify-content: center; align-items: center; gap: 20px; margin-top: 12px; }
.trip-gallery__viewer-nav button { border: 1px solid #d5e2e7; border-radius: 50%; background: #fff; width: 40px; height: 40px; }
@media (max-width: 600px) { .trip-gallery__stage { border-radius: 20px; } .trip-gallery__viewer-content { padding: 54px 8px 16px; } }
</style>
