import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { fetchCityHeroPhotos, resolvePublicCityHeroPhoto } from '../service/cityHeroPhotos'

const emptyPhotos = () => ({ defaults: [], overrides: {}, overridesAvailable: false })
const retryDelays = [800, 2000, 5000]

export function useCityHeroPhoto(getCityId) {
  const photos = ref(emptyPhotos())
  const photo = computed(() => resolvePublicCityHeroPhoto(getCityId(), photos.value))
  let version = 0
  let timer

  async function refresh(attempt = 0) {
    clearTimeout(timer)
    const request = ++version
    if (!getCityId()) return
    const result = await fetchCityHeroPhotos({ allowPartial: true })
    if (request !== version) return
    photos.value = result
    // Unknown visibility stays hidden, but a transient failure must not require
    // a page reload. Retry metadata too, not just the image bytes.
    if ((!result.overridesAvailable || !result.defaultsAvailable) && attempt < retryDelays.length) {
      timer = setTimeout(() => refresh(attempt + 1), retryDelays[attempt])
    }
  }
  function resume() { if (getCityId()) refresh() }
  function onVisibilityChange() { if (document.visibilityState === 'visible') resume() }

  watch(getCityId, () => {
    version++
    clearTimeout(timer)
    photos.value = emptyPhotos()
    resume()
  }, { immediate: true })
  onMounted(() => {
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', onVisibilityChange)
  })
  onBeforeUnmount(() => {
    version++
    clearTimeout(timer)
    window.removeEventListener('online', resume)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  })
  return { photo }
}
