import $api from '../plugins/axios'

export async function saveCityHeroPhoto(id, data, image) {
  const body = new FormData()
  body.append('data', JSON.stringify(data))
  if (image) body.append('image', image)
  const response = await $api.post(`/location/city-hero/${encodeURIComponent(id)}`, body)
  return response.data
}

export async function resetCityHeroPhoto(id, revision) {
  const response = await $api.delete(`/location/city-hero/${encodeURIComponent(id)}`, { data: { revision } })
  return response.data
}
