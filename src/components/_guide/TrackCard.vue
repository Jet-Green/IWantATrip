<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
    track: Object,
    variant: { type: String, default: 'default' }
})

const track = computed(() => props.track || {})
const failedImage = ref(false)
const catalogImage = computed(() => [ ...(Array.isArray(track.value.images) ? track.value.images : []), ...(Array.isArray(track.value.places) ? track.value.places.flatMap(place => place?.images || []) : []) ].find(image => typeof image === 'string' && image.trim()) || '')
const lengthLabel = computed(() => Number(track.value.length) > 0 && Number.isFinite(Number(track.value.length)) ? `${Number(track.value.length).toLocaleString('ru-RU')} км` : '')
watch(catalogImage, () => failedImage.value = false)

const formatDuration = (minutes) => {
    if (!minutes) return 'не рассчитано'
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    if (hours > 0) {
        return `${hours} ч ${mins} мин`
    }
    return `${mins} мин`
}

const placesCount = computed(() => {
    if (Array.isArray(track.value.places)) {
        return track.value.places.length
    }
    return 0
})

const previewImage = computed(() => {
    if (Array.isArray(track.value.places) && track.value.places.length > 0) {
        const firstPlace = track.value.places[0]
        if (firstPlace?.images?.length) {
            return firstPlace.images[0]
        }
    }
    return null
})

const placesNames = computed(() => {
    if (Array.isArray(track.value.places) && track.value.places.length > 0) {
        return track.value.places.map(place => place?.title || place?.name).filter(Boolean).join(' — ')
    }
    return ''
})
</script>

<template>
    <RouterLink v-if="variant === 'catalog'" :to="{ path: '/track', query: { _id: track._id } }" class="route-card">
        <div class="route-card__image"><img v-if="catalogImage && !failedImage" :src="catalogImage" alt="" loading="lazy" @error="failedImage = true" /><div v-else class="route-card__empty"><MdiIcon name="map-marker-path" size="44px" /><span>Фотографии пока нет</span></div></div>
        <div class="route-card__content"><div class="route-card__meta"><span v-if="track.type">{{ track.type }}</span><span v-if="lengthLabel">{{ lengthLabel }}</span><span>{{ placesCount }} {{ placesCount % 10 === 1 && placesCount % 100 !== 11 ? 'остановка' : placesCount % 10 >= 2 && placesCount % 10 <= 4 && !(placesCount % 100 >= 12 && placesCount % 100 <= 14) ? 'остановки' : 'остановок' }}</span></div><h2>{{ track.title || 'Маршрут' }}<MdiIcon name="arrow-top-right" size="19px" /></h2><p v-if="track.subtitle">{{ track.subtitle }}</p><p v-else-if="placesNames">{{ placesNames }}</p></div>
    </RouterLink>
    <div v-else class="card" :style="previewImage ? { backgroundImage: `url(${previewImage})` } : null">
        <!-- <div class="track-preview">
            <div v-if="!previewImage" class="track-icon">
                <MdiIcon name="map-marker-path" />
            </div>
        </div> -->
        <div class="content">
            <div class="title">{{ track.title }}</div>

            <div class="meta">
                <span class="type">{{ track.type || 'пешком' }}</span>
                <span v-if="track.length" class="sep">•</span>
                <span v-if="track.length" class="detail">{{ track.length }} км</span>
                <span v-if="track.duration" class="sep">•</span>
                <span v-if="track.duration" class="detail">{{ formatDuration(track.duration) }}</span>
            </div>

            <div v-if="placesNames" class="places">{{ placesNames }}</div>
        </div>
    </div>
</template>

<style scoped lang="scss">
.route-card { display: block; color: #434343; height: 100%; }
.route-card__image { aspect-ratio: 1.55; overflow: hidden; background: #eaf0ed; border-radius: 28px 14px 28px 14px; }
.route-card__image img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .25s; }
.route-card:hover .route-card__image img { transform: scale(1.025); }
.route-card__empty { height: 100%; display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 12px; color: #7b9089; font-size: 13px; }
.route-card__content { padding: 17px 0 8px; }
.route-card__meta { display: flex; flex-wrap: wrap; gap: 6px 14px; color: #718086; font-size: 12px; line-height: 1.6; margin-bottom: 9px; }
.route-card h2 { font-size: 20px; font-weight: 500; line-height: 1.4; margin: 0; color: #434343; display: flex; justify-content: space-between; gap: 14px; overflow-wrap: anywhere; }
.route-card h2 :deep(svg) { flex-shrink: 0; margin-top: 4px; }
.route-card p { margin: 10px 0 0; font-size: 14px; line-height: 1.65; color: #778086; overflow-wrap: anywhere; }
.route-card:focus-visible { outline: 3px solid #ff6600; outline-offset: 6px; border-radius: 28px 14px 0 0; }
@media (prefers-reduced-motion: reduce) { .route-card__image img { transition: none; } }

.card {
    overflow: hidden;
    cursor: pointer;
    height: 100%;
    border: 1px solid #e8e8e8;

    transition: all 0.3s;
    background: #fff;

    &:hover {
        transform: translateY(-2px);
    }

    aspect-ratio: 270 / 175;
    background-size: cover;
    background-position: center;
    display: flex;
    align-items: end;
    padding: 0;
    border-radius: 22px;
}

.track-icon {
    font-size: 80px;
    color: white;
    opacity: 0.9;
}

.content {
    width: 100%;
    padding: 10px 18px 10px 18px;
    background: linear-gradient(to bottom, transparent, #484848);
}

.meta {
    font-size: 10px;
    text-transform: uppercase;
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 4px;

    color: white;
    font-weight: 500;
}

.sep {
    opacity: 0.6;
}

.detail {
    color: white;
}

.title {
    // font-size: clamp(1rem, 0.55rem + 0.8vw, 1.25rem);
    font-size: clamp(1rem, 0.7017rem + 0.8523vw, 1.375rem);
    font-weight: 900;
    color: white;
    margin-bottom: 4px;
    text-overflow: ellipsis;
}

.places {
    font-weight: 500;

    font-size: 12px;
    color: white;
    line-height: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
}
</style>
