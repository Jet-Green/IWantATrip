const apiRoot = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const assetsRoot = `${import.meta.env.BASE_URL}city-hero/`

async function readJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-cache' })
  if (!response.ok) throw new Error('Не удалось загрузить фоны городов')
  return response.json()
}

async function readDefaults() {
  const rows = await readJson(`${assetsRoot}manifest.json`)
  if (!Array.isArray(rows)) throw new Error('Некорректный список исходных фотографий')
  return rows
}

async function readOverrides() {
  const rows = await readJson(`${apiRoot}/location/city-hero`)
  if (!rows || Array.isArray(rows) || typeof rows !== 'object') {
    throw new Error('Некорректный список настроек фотографий')
  }
  return rows
}

// The editor needs the current revision before it can safely save changes.
// The public page can still show a bundled image if the API is unavailable.
export async function fetchCityHeroPhotos({ allowPartial = false } = {}) {
  const defaultsRequest = readDefaults()
  const overridesRequest = readOverrides()
  const [defaults, overrides] = await Promise.all([
    allowPartial ? defaultsRequest.catch(() => []) : defaultsRequest,
    allowPartial ? overridesRequest.catch(() => ({})) : overridesRequest,
  ])
  return { defaults, overrides }
}

export function resolveCityHeroPhoto(id, defaults, overrides) {
  if (!id) return null
  const bundled = defaults.find(entry => entry.city_ids.includes(id))
  const saved = overrides[id]
  const override = saved?.deleted ? undefined : saved
  // Uploaded photos must carry their own credit, including optional fields.
  const base = override?.image_url ? undefined : bundled
  if (!base && !override?.image_url) return null
  const photo = { ...base, ...override }
  if (!photo.author || !photo.license || !photo.license_url || !photo.source_page) return null

  const [x, y] = (base?.css_object_position || '50% 50%').split(/\s+/).map(parseFloat)
  const initialCrop = { x, y, zoom: 1 }
  return {
    ...photo,
    image_url: override?.image_url ? `${apiRoot}${override.image_url}` : `${assetsRoot}${base.file}`,
    crop: { ...initialCrop, ...override?.crop },
    mobile_crop: { ...initialCrop, ...override?.mobile_crop },
  }
}
