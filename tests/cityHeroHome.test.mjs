import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { computed, nextTick, ref, watch, effectScope } from 'vue'

const sfc = await readFile(new URL('../src/components/ladingPage/FirstSection.vue', import.meta.url), 'utf8')
const script = sfc.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .*;\s*$/gm, '')
const source = await readFile(new URL('../src/service/cityHeroPhotos.js', import.meta.url), 'utf8')
const code = source.replaceAll('import.meta.env', JSON.stringify({ BASE_URL: '/', VITE_API_URL: '' }))
const { resolvePublicCityHeroPhoto } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const defaults = [{ city_ids: ['visible', 'hidden'], file: 'test.webp', author: 'Test', license: 'CC0', license_url: 'https://example.test/license', source_page: 'https://example.test/source' }]

function home(photos) {
  const locations = ref({ location: { _id: 'hidden' } })
  const requests = []
  let mounted
  class Image {
    set src(url) { requests.push({ url, image: this, complete: this.onload }) }
  }
  const scope = effectScope()
  const create = new Function('useRouter', 'computed', 'onMounted', 'ref', 'watch', 'useLocations', 'fetchCityHeroPhotos', 'resolvePublicCityHeroPhoto', 'Image', `${script}\nreturn { loadedPhoto, showCredit }`)
  const state = scope.run(() => create(() => ({}), computed, callback => { mounted = callback }, ref, watch, () => locations.value, async () => photos, resolvePublicCityHeroPhoto, Image))
  return { locations, requests, mounted: async () => { await mounted(); await nextTick() }, ...state, stop: () => scope.stop() }
}

test('home never requests a hidden photo; stale loads cannot restore a photo or its credit', async () => {
  const page = home({ defaults, overrides: { hidden: { hidden: true, deleted: true } }, overridesAvailable: true })
  try {
    await page.mounted()
    assert.equal(page.requests.length, 0)
    assert.equal(page.loadedPhoto.value, null)
    page.locations.value.location = { _id: 'visible' }
    await nextTick()
    assert.equal(page.requests.length, 1)
    const stale = page.requests[0].complete
    page.locations.value.location = { _id: 'hidden' }
    await nextTick()
    stale()
    assert.equal(page.loadedPhoto.value, null)
    assert.equal(page.requests.length, 1)
    page.locations.value.location = { _id: 'visible' }
    await nextTick()
    page.requests[1].complete()
    assert.ok(page.loadedPhoto.value)
    page.showCredit.value = true
    page.locations.value.location = { _id: 'hidden' }
    await nextTick()
    assert.equal(page.loadedPhoto.value, null)
    assert.equal(page.showCredit.value, false)
  } finally { page.stop() }
})

test('unknown API visibility keeps the standard home background without an image request', async () => {
  const page = home({ defaults, overrides: {}, overridesAvailable: false })
  try {
    await page.mounted()
    page.locations.value.location = { _id: 'visible' }
    await nextTick()
    assert.equal(page.requests.length, 0)
    assert.equal(page.loadedPhoto.value, null)
  } finally { page.stop() }
})
