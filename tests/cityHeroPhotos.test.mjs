import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('../src/service/cityHeroPhotos.js', import.meta.url), 'utf8')
const defaults = JSON.parse(await readFile(new URL('../public/city-hero/manifest.json', import.meta.url), 'utf8'))
const bundled = defaults[0]
const id = bundled.city_ids[0]
async function service(env = {}) {
  const code = source.replaceAll('import.meta.env', JSON.stringify({ BASE_URL: '/', VITE_API_URL: 'https://api.example.test/api/', ...env }))
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

test('ordinary production uses the media bucket and preserves every default credit/crop', async () => {
  const { resolveCityHeroPhoto: resolve } = await service({ PROD: true })
  for (const row of defaults) {
    for (const city of row.city_ids) {
      const photo = resolve(city, defaults, {})
      assert.equal(photo.image_url, `https://storage.yandexcloud.net/goroda-img/city-hero/defaults/${row.file}`)
      for (const field of ['author', 'author_url', 'license', 'license_url', 'source_page']) assert.equal(photo[field], row[field])
      assert.equal(photo.crop.zoom, 1)
      assert.deepEqual(photo.crop, photo.mobile_crop)
    }
  }
  assert.equal(resolve('city-without-photo', defaults, {}), null)
  assert.equal(resolve(null, defaults, {}), null)
})

test('development stays local; an explicit root works for isolated production preview', async () => {
  const dev = await service({ PROD: false, BASE_URL: '/preview/' })
  assert.equal(dev.resolveCityHeroPhoto(id, defaults, {}).image_url, `/preview/city-hero/${bundled.file}`)
  const preview = await service({ PROD: true, VITE_CITY_HERO_DEFAULTS_URL: '/city-hero' })
  assert.equal(preview.resolveCityHeroPhoto(id, defaults, {}).image_url, `/city-hero/${bundled.file}`)
})

test('uploaded absolute HTTPS, legacy paths, reset, metadata-only and historical states', async () => {
  const { resolveCityHeroPhoto: resolve } = await service({ PROD: true })
  const uploaded = { ...bundled, image_url: 'https://storage.yandexcloud.net/goroda-img/city-hero/uploads/test.webp', author: 'Uploaded author', crop: { x: 23, y: 67, zoom: 2 }, mobile_crop: { x: 12, y: 30, zoom: 1.5 } }
  const photo = resolve(id, defaults, { [id]: uploaded })
  assert.equal(photo.image_url, uploaded.image_url)
  assert.equal(photo.author, uploaded.author)
  assert.deepEqual(photo.crop, uploaded.crop)
  assert.deepEqual(photo.mobile_crop, uploaded.mobile_crop)
  assert.equal(resolve(id, defaults, { [id]: { ...uploaded, image_url: '/images/city-hero/legacy.webp' } }).image_url, 'https://api.example.test/api/images/city-hero/legacy.webp')
  assert.equal(resolve(id, defaults, { [id]: { ...uploaded, deleted: true } }).author, bundled.author)
  assert.equal(resolve(id, defaults, { [id]: { crop: uploaded.crop } }).image_url, `https://storage.yandexcloud.net/goroda-img/city-hero/defaults/${bundled.file}`)
  assert.equal(resolve(id, defaults, { [id]: { image_url: uploaded.image_url } }), null)
  assert.equal(resolve('city-without-photo', defaults, { 'city-without-photo': uploaded }).image_url, uploaded.image_url)
})

test('manifest is local in production; public API failure leaves defaults available', async () => {
  const { fetchCityHeroPhotos } = await service({ PROD: true })
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async url => {
    requests.push(url)
    if (url === '/city-hero/manifest.json') return { ok: true, json: async () => defaults }
    throw Error('Isolated API failure')
  }
  try {
    assert.deepEqual(await fetchCityHeroPhotos({ allowPartial: true }), { defaults, overrides: {} })
    assert.deepEqual(requests, ['/city-hero/manifest.json', 'https://api.example.test/api/location/city-hero'])
    await assert.rejects(fetchCityHeroPhotos(), /Isolated API failure/)
  } finally { globalThis.fetch = originalFetch }
})
