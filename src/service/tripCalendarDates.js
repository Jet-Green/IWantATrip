/** Same author-timezone convention as formatTripDate in tripDateService.js. */
export function tripDayKey(timestamp, timezoneOffset) {
  if (timestamp === undefined || timestamp === null || timestamp === '') return ''
  const value = Number(timestamp)
  if (!Number.isFinite(value)) return ''
  const offset = Number(timezoneOffset)
  const hasOffset = Number.isFinite(offset)
  const date = new Date(hasOffset ? value - offset : value)
  if (!Number.isFinite(date.getTime())) return ''
  if (hasOffset) return date.toISOString().slice(0, 10)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Each repeat is its own interval; children inherit the author's timezone. */
export function tripOccurrences(trips) {
  const seen = new Set()
  const occurrences = []
  for (const trip of trips) {
    for (const departure of [trip, ...(trip.children ?? [])]) {
      const timezoneOffset = departure.timezoneOffset ?? trip.timezoneOffset
      const startDay = tripDayKey(departure.start, timezoneOffset)
      const endDay = tripDayKey(departure.end, timezoneOffset)
      const id = departure._id?._id ?? departure._id ?? trip._id
      const key = `${id}:${departure.start}:${departure.end}`
      if (!startDay || !endDay || startDay > endDay || seen.has(key)) continue
      seen.add(key)
      occurrences.push({ ...departure, timezoneOffset, startDay, endDay })
    }
  }
  return occurrences
}
