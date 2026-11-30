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

export async function fetchCityHeroHistory(id, before) {
  const response = await $api.get(`/location/city-hero/${encodeURIComponent(id)}/history`, {
    params: before ? { before } : {},
  })
  return response.data
}

export async function restoreCityHeroPhoto(id, revision, targetRevision) {
  const response = await $api.post(`/location/city-hero/${encodeURIComponent(id)}/restore`, { revision, targetRevision })
  return response.data
}

export async function setCityHeroVisibility(id, hidden, revision) {
  const response = await $api.put(`/location/city-hero/${encodeURIComponent(id)}/visibility`, { hidden, revision })
  return response.data
}

export async function saveCitySummary(id, summary, expectedSummary) {
  const response = await $api.put(`/location/city-summary/${encodeURIComponent(id)}`, { summary, expectedSummary })
  return response.data
}
