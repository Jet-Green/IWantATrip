<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'

const emit = defineEmits(['load', 'error'])
const props = defineProps({
  src: { type: String, required: true },
  crop: { type: Object, required: true },
  mobileCrop: Object,
  mode: { type: String, default: 'auto' },
  alt: { type: String, default: '' },
  loading: { type: String, default: 'eager' },
})

const image = ref(null)
const attempt = ref(0)
let retryTimer
function loaded(event) {
  if (event.target !== image.value) return
  clearTimeout(retryTimer)
  emit('load', event)
}
function failed(event) {
  if (event.target !== image.value) return
  emit('error', event)
  clearTimeout(retryTimer)
  if (attempt.value < 2) retryTimer = setTimeout(() => { attempt.value++ }, 800 * (attempt.value + 1))
}
async function checkCached() {
  await nextTick()
  if (image.value?.complete && image.value.naturalWidth > 0) loaded({ target: image.value })
}
function resume() {
  if (image.value?.naturalWidth > 0) return
  attempt.value++
}
watch(() => props.src, () => {
  clearTimeout(retryTimer)
  attempt.value = 0
  checkCached()
}, { flush: 'post' })
onMounted(() => {
  checkCached()
  window.addEventListener('online', resume)
})
onBeforeUnmount(() => {
  clearTimeout(retryTimer)
  window.removeEventListener('online', resume)
})

const framing = computed(() => {
  const desktop = props.crop
  const mobile = props.mobileCrop || desktop
  return {
    '--desktop-position': `${desktop.x}% ${desktop.y}%`,
    '--mobile-position': `${mobile.x}% ${mobile.y}%`,
    '--desktop-zoom': desktop.zoom ?? 1,
    '--mobile-zoom': mobile.zoom ?? 1,
  }
})
</script>

<template>
  <div class="photo-frame" :class="`photo-frame--${mode}`" :style="framing">
    <img
      ref="image"
      :key="`${src}:${attempt}`"
      :src="src"
      :alt="alt"
      :loading="loading"
      draggable="false"
      @load="loaded"
      @error="failed"
    />
  </div>
</template>

<style scoped>
.photo-frame {
  --position: var(--desktop-position);
  --zoom: var(--desktop-zoom);
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.photo-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: var(--position);
  transform-origin: var(--position);
  transform: scale(var(--zoom));
}
.photo-frame--mobile {
  --position: var(--mobile-position);
  --zoom: var(--mobile-zoom);
}
@media (max-width: 767px) {
  .photo-frame--auto {
    --position: var(--mobile-position);
    --zoom: var(--mobile-zoom);
  }
}
</style>
