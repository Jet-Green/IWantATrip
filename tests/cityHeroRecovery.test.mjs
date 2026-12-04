import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { computed, effectScope, nextTick, reactive, ref, watch } from 'vue'

const service = (await readFile(new URL('../src/service/cityHeroPhotos.js', import.meta.url), 'utf8'))
  .replaceAll('import.meta.env', JSON.stringify({ BASE_URL: '/', VITE_API_URL: '' }))
const { resolvePublicCityHeroPhoto } = await import(`data:text/javascript;base64,${Buffer.from(service).toString('base64')}`)
const composable = (await readFile(new URL('../src/composables/useCityHeroPhoto.js', import.meta.url), 'utf8'))
  .replace(/^import .*$/gm, '').replace('export function', 'function')
const defaults = [{ city_ids: ['first', 'second'], file: 'same.webp', author: 'Test', license: 'CC0', license_url: 'https://example.test/license', source_page: 'https://example.test/photo' }]
const success = { defaults, overrides: {}, overridesAvailable: true, defaultsAvailable: true }
const unknown = { ...success, overridesAvailable: false }
const flush = async () => { await Promise.resolve(); await nextTick(); await Promise.resolve() }
const defer = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
function harness(fetchPhotos) {
  const city = ref('')
  const scope = effectScope()
  const timers = new Map()
  const events = {}
  let stop
  const create = new Function('computed', 'ref', 'watch', 'onMounted', 'onBeforeUnmount', 'fetchCityHeroPhotos', 'resolvePublicCityHeroPhoto', 'setTimeout', 'clearTimeout', 'window', 'document', `${composable}; return useCityHeroPhoto`)
  const surface = { visibilityState: 'visible', addEventListener(name, cb) { events[name] = cb }, removeEventListener(name) { delete events[name] } }
  const usePhoto = create(computed, ref, watch, cb => cb(), cb => { stop = cb }, fetchPhotos, resolvePublicCityHeroPhoto, cb => { const key = Symbol(); timers.set(key, cb); return key }, key => timers.delete(key), surface, surface)
  const state = scope.run(() => usePhoto(() => city.value))
  return { city, ...state, events, timers, async retry() { const [key, cb] = timers.entries().next().value; timers.delete(key); cb(); await flush() }, stop() { stop(); scope.stop() } }
}

test('select and restore: transient metadata failures recover without reload; online and visibility refresh', async () => {
  const results = [unknown, success, success, success]
  let requests = 0
  const page = harness(async () => { requests++; return results.shift() })
  assert.equal(requests, 0)
  page.city.value = 'first'; await flush()
  assert.equal(page.photo.value, null)
  assert.equal(page.timers.size, 1)
  await page.retry()
  assert.equal(page.photo.value.image_url, '/city-hero/same.webp')
  page.events.online(); await flush()
  page.events.visibilitychange(); await flush()
  assert.equal(requests, 4)
  assert.ok(page.photo.value)
  page.stop()
  assert.deepEqual(Object.keys(page.events), [])
})

test('metadata race, hidden city and reset: stale responses cannot revive a previous city', async () => {
  const first = defer(), second = defer()
  const results = [first.promise, second.promise, success]
  const page = harness(() => results.shift())
  page.city.value = 'first'; await flush()
  page.city.value = 'second'; await flush()
  second.resolve({ ...success, overrides: { second: { hidden: true } } }); await flush()
  assert.equal(page.photo.value, null)
  first.resolve(success); await flush()
  assert.equal(page.photo.value, null)
  page.city.value = 'first'; await flush()
  assert.ok(page.photo.value)
  page.city.value = ''; await flush()
  assert.equal(page.photo.value, null)
  assert.equal(page.timers.size, 0)
  page.stop()
})

test('manifest failure retries, exhausted retries stay hidden, and unmount cancels pending recovery', async () => {
  let requests = 0
  const page = harness(async () => { requests++; return { ...unknown, defaultsAvailable: false } })
  page.city.value = 'first'; await flush()
  for (let n = 0; n < 3; n++) await page.retry()
  assert.equal(requests, 4)
  assert.equal(page.timers.size, 0)
  assert.equal(page.photo.value, null)
  page.events.online(); await flush()
  assert.equal(page.timers.size, 1)
  page.stop()
  assert.equal(page.timers.size, 0)
})

test('image: cached completion emits load, errors retry, stale DOM events are ignored, cleanup cancels retries', async () => {
  const sfc = await readFile(new URL('../src/components/CityHeroImage.vue', import.meta.url), 'utf8')
  const script = sfc.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm, '')
  const props = reactive({ src: '/photo.webp', crop: { x: 50, y: 50, zoom: 1 } })
  const events = [], timers = new Map()
  let mounted, unmounted
  const create = new Function('computed', 'ref', 'watch', 'nextTick', 'onMounted', 'onBeforeUnmount', 'defineProps', 'defineEmits', 'setTimeout', 'clearTimeout', 'window', `${script}; return { image, attempt, failed, loaded }`)
  const scope = effectScope()
  const state = scope.run(() => create(computed, ref, watch, nextTick, cb => { mounted = cb }, cb => { unmounted = cb }, () => props, () => (...args) => events.push(args), cb => { const key = Symbol(); timers.set(key, cb); return key }, key => timers.delete(key), { addEventListener() {}, removeEventListener() {} }))
  state.image.value = { complete: true, naturalWidth: 100 }
  mounted(); await flush()
  assert.equal(events.at(-1)[0], 'load')
  const image = state.image.value
  state.failed({ target: image })
  assert.equal(events.at(-1)[0], 'error')
  assert.equal(timers.size, 1)
  const retry = timers.values().next().value; timers.clear(); retry()
  assert.equal(state.attempt.value, 1)
  props.src = '/new.webp'; await flush()
  assert.equal(state.attempt.value, 0)
  state.image.value = { complete: false, naturalWidth: 0 }
  const before = events.length
  state.loaded({ target: image })
  assert.equal(events.length, before)
  state.failed({ target: state.image.value })
  unmounted(); scope.stop()
  assert.equal(timers.size, 0)
})

test('city page arrows use bundled SVG controls throughout repeated section states', async () => {
  const landing = await readFile(new URL('../src/views/Landing.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(landing, /[↗→←↓]/)
  assert.match(landing, /name="arrow-right"/)
  assert.match(landing, /name="arrow-left"/)
  const icons = JSON.parse(await readFile(new URL('../src/components/local-icons.json', import.meta.url), 'utf8'))
  assert.ok(icons['arrow-right'].body)
  assert.ok(icons['arrow-left'].body)
})
