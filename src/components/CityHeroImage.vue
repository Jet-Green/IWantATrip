<script setup>
import { computed } from 'vue'

const emit = defineEmits(['load', 'error'])
const props = defineProps({
  src: { type: String, required: true },
  crop: { type: Object, required: true },
  mobileCrop: Object,
  mode: { type: String, default: 'auto' },
  alt: { type: String, default: '' },
  loading: { type: String, default: 'eager' },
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
      :src="src"
      :alt="alt"
      :loading="loading"
      draggable="false"
      @load="emit('load', $event)"
      @error="emit('error', $event)"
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
