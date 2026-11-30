import summaries from '../data/citySummaries.json'

export function resolveCitySummary(id, location) {
  return (location?._id === id && typeof location.summary === 'string' && location.summary.trim()) || summaries[id] || ''
}
