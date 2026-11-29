import { tripDayKey, tripOccurrences } from './tripCalendarDates.js'

const HOUR = 60 * 60 * 1000
// The legacy API requires two numeric bounds even for an open-ended search.
export const MAX_TRIP_TIMESTAMP = 8640000000000000

/** Selected timestamps denote calendar days in the visitor's timezone. */
export function calendarTripRange(start, end) {
    const firstDay = tripDayKey(start)
    const lastDay = tripDayKey(end)
    const startDay = firstDay || lastDay
    const endDay = firstDay && lastDay ? lastDay : ''
    if (!startDay || (endDay && startDay > endDay)) return null
    return {
        startDay,
        endDay,
        // Include author-local timestamps throughout the world's UTC offsets.
        start: Date.parse(`${startDay}T00:00:00.000Z`) - 14 * HOUR,
        end: endDay ? Date.parse(`${endDay}T23:59:59.999Z`) + 14 * HOUR : MAX_TRIP_TIMESTAMP,
    }
}

/** Match one departure: a lower start bound, plus an optional upper end bound. */
export function matchingCalendarOccurrence(trip, range) {
    return tripOccurrences([trip])
        .filter(({ startDay, endDay }) => startDay >= range.startDay && (!range.endDay || endDay <= range.endDay))
        .sort((a, b) => a.startDay.localeCompare(b.startDay))[0]
}

// Даты тура (start/end) хранятся как таймстамп локальной полуночи автора,
// а сдвиг его часового пояса — в поле timezoneOffset тура. Поэтому при выводе
// сдвиг вычитается, а дата печатается в UTC: иначе у зрителя из другого пояса
// дата уезжает на день.

/**
 * Дата тура в формате ДД.ММ.ГГ.
 * Если timezoneOffset у тура не сохранён (старые туры, созданные из каталога),
 * печатаем дату в поясе зрителя — это лучше, чем пустая строка.
 * @param {number|string} timestamp
 * @param {number} [timezoneOffset] сдвиг пояса автора в миллисекундах
 * @returns {string} пустая строка, если даты нет
 */
export function formatTripDate(timestamp, timezoneOffset) {
    const ts = Number(timestamp)
    if (!Number.isFinite(ts)) return ''

    const offset = Number(timezoneOffset)
    const hasOffset = Number.isFinite(offset)

    const date = new Date(hasOffset ? ts - offset : ts)
    if (Number.isNaN(date.getTime())) return ''

    return date.toLocaleDateString('ru-RU', {
        year: '2-digit',
        month: '2-digit',
        day: '2-digit',
        ...(hasOffset ? { timeZone: 'UTC' } : {}),
    })
}

/**
 * Период тура для карточек: «ДД.ММ.ГГ» или «с ДД.ММ.ГГ по ДД.ММ.ГГ».
 * Если тур уже прошёл, показываем ближайшую будущую дату из дочерних туров.
 * @param {object} trip
 * @returns {string} пустая строка, если дат нет
 */
export function formatTripPeriod(trip) {
    if (!trip) return ''

    // Search metadata preserves parent identity and booking data while showing
    // the departure that actually fits the selected calendar interval.
    const displayed = trip.calendarOccurrence ?? trip
    let start = formatTripDate(displayed.start, displayed.timezoneOffset)
    let end = formatTripDate(displayed.end, displayed.timezoneOffset)

    if (!trip.calendarOccurrence && trip.start < Date.now()) {
        for (const child of trip.children ?? []) {
            if (child?.start >= Date.now()) {
                start = formatTripDate(child.start, child.timezoneOffset ?? trip.timezoneOffset)
                end = formatTripDate(child.end, child.timezoneOffset ?? trip.timezoneOffset)
            }
        }
    }

    if (start === end) return start
    if (!start || !end) return start || end

    return 'с ' + start + ' по ' + end
}
