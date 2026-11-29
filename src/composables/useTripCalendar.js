import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TripService from '../service/TripService.js'
import { MAX_TRIP_TIMESTAMP } from '../service/tripDateService.js'
import { tripDayKey, tripOccurrences } from '../service/tripCalendarDates.js'

export function useTripCalendar({ filters, startDate, endDate }) {
  const activeCalendar = ref('')
  const state = ref('idle')
  const occurrences = ref([])
  let version = 0
  let timer
  let loadedKey = ''
  const key = computed(() => JSON.stringify(filters.value))

  async function load(requestVersion, requestKey, filter) {
    state.value = 'loading'
    try {
      // Cover today's author-local midnight even at UTC+14. The no-date API
      // starts at Date.now() and would silently omit today's departures.
      const now = new Date()
      const today = tripDayKey(now.getTime(), undefined)
      const rangeStart = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - 14 * 60 * 60 * 1000
      const rangeEnd = MAX_TRIP_TIMESTAMP
      const intervals = new Map()
      for (let cursor = 1; ; cursor++) {
        const response = await TripService.fetchTrips(cursor, filter.lon, filter.lat, filter.query,
          rangeStart, rangeEnd, filter.type, filter.query, filter.radius, filter.location)
        if (requestVersion !== version) return
        if (!Array.isArray(response.data)) throw new Error('Invalid trip response')
        if (!response.data.length) break
        for (const { startDay, endDay } of tripOccurrences(response.data)) {
          if (startDay >= today) intervals.set(`${startDay}:${endDay}`, { startDay, endDay })
        }
      }
      occurrences.value = [...intervals.values()]
      loadedKey = requestKey
      state.value = 'ready'
    } catch {
      if (requestVersion === version) state.value = 'error'
    }
  }

  function schedule() {
    clearTimeout(timer)
    const requestVersion = ++version
    if (loadedKey === key.value) {
      state.value = 'ready'
      return
    }
    state.value = 'idle'
    if (!activeCalendar.value) return
    state.value = 'loading'
    const filter = { ...filters.value }
    const requestKey = key.value
    timer = setTimeout(() => load(requestVersion, requestKey, filter), 300)
  }

  function openCalendar(kind, open) {
    activeCalendar.value = open ? kind : (activeCalendar.value === kind ? '' : activeCalendar.value)
    if (open && state.value !== 'loading') schedule()
  }
  function retry() { loadedKey = ''; schedule() }
  watch(key, schedule)
  onBeforeUnmount(() => { clearTimeout(timer); version++ })

  const marks = computed(() => {
    const starts = new Set()
    const ends = new Set()
    if (state.value === 'ready') for (const item of occurrences.value) {
      // The opposite boundary must contain the whole trip, including repeats.
      if (!endDate.value || item.endDay <= endDate.value) starts.add(item.startDay)
      if (!startDate.value || item.startDay >= startDate.value) ends.add(item.endDay)
    }
    return { start: starts, end: ends }
  })
  const hasMarks = computed(() => Boolean(marks.value[activeCalendar.value]?.size))
  function marked(date, kind) { return marks.value[kind].has(date.format('YYYY-MM-DD')) }
  return { state, activeCalendar, marked, hasMarks, openCalendar, retry }
}
