<script setup>
import { computed, ref, watch } from 'vue'
const props = defineProps({ days: { type: [Array, String], default: () => [] } })
const opened = ref([0])
// Previews describe the day's distinguishing activity; the original program stays intact below.
function programPreview(document, text) {
    const normalize = value => value.replace(/\s+/g, ' ').trim()
    const blocks = [...document.body.querySelectorAll('h1, h2, h3, h4, p, li')]
        .flatMap(node => node.textContent.split(/\n/).map(normalize)).filter(Boolean)
    const lines = blocks.length ? blocks : text.split(/\n/).map(normalize).filter(Boolean)
    const substantive = line => {
        const withoutTime = line.replace(/^\d{1,2}[:.]\d{2}\s*[-–—]?\s*/, '')
        if (/^(?:завтрак|обед|ужин|перекус|возвращение|самостоятельное возвращение|освобождение номеров)(?=\s|[.,:;!?]|$)/iu.test(withoutTime)) return false
        if (/^(?:трансфер|посадка|вылет|прил[её]т|отправление|прибытие)(?=\s|[.,:;!?]|$)/iu.test(withoutTime)) {
            return /экскурси|посещени|парк|музей|храм|дворец|зоопарк|прогулк/iu.test(withoutTime)
        }
        return !/^(?:день\s*\d+|\d+\s*день)[. :]*$/iu.test(withoutTime)
    }
    const headings = [...document.body.querySelectorAll('h1, h2, h3, h4')].map(node => normalize(node.textContent))
    const selected = headings.find(substantive)
        || lines.find(line => /экскурсионная программа/iu.test(line) && substantive(line))
        || lines.find(substantive)
        || lines[0]
        || ''
    if (selected.length <= 200) return selected
    const excerpt = selected.slice(0, 200)
    return excerpt.slice(0, Math.max(excerpt.lastIndexOf(' '), 160)).trimEnd() + '…'
}
const sections = computed(() => {
    const source = Array.isArray(props.days) ? props.days : [props.days]
    return source.map((day, index) => {
        const html = typeof day === 'string' ? day : String(day?.description ?? day?.content ?? day?.html ?? '')
        const document = new DOMParser().parseFromString(html, 'text/html')
        const text = document.body.textContent?.trim() || ''
        return { index, html, text, preview: programPreview(document, text), isHtml: /<\/?[a-z][\s\S]*>/i.test(html) }
    }).filter(day => day.text || /<(img|video|iframe)\b/i.test(day.html))
})
watch(sections, () => { opened.value = sections.value.length ? [sections.value[0].index] : [] })
const allOpen = computed(() => sections.value.every(day => opened.value.includes(day.index)))
function toggleAll() { opened.value = allOpen.value ? [] : sections.value.map(day => day.index) }
function toggle(index, event) {
    if (event.target.open && !opened.value.includes(index)) opened.value.push(index)
    if (!event.target.open) opened.value = opened.value.filter(value => value !== index)
}
</script>

<template>
    <section v-if="sections.length" class="trip-program" aria-labelledby="trip-program-heading">
        <div class="trip-program__heading">
            <h2 id="trip-program-heading">{{ sections.length === 1 ? 'Программа поездки' : 'Программа по дням' }}</h2>
            <button v-if="sections.length > 1" type="button" class="trip-program__toggle" @click="toggleAll">{{ allOpen ? 'Свернуть все дни' : 'Раскрыть все дни' }}</button>
        </div>
            <div class="trip-program__days">
                <details v-for="day in sections" :key="day.index" :id="`trip-program-day-${day.index}`" :open="opened.includes(day.index)" @toggle="toggle(day.index, $event)">
                    <summary>
                        <span class="trip-program__summary"><strong>{{ sections.length === 1 ? 'Что нас ждёт' : `День ${day.index + 1}` }}</strong><span v-if="!opened.includes(day.index)" class="trip-program__preview">{{ day.preview }}</span></span>
                        <span class="trip-program__chevron" aria-hidden="true">⌄</span>
                    </summary>
                    <div class="trip-program__content" :class="{ 'trip-program__content--plain': !day.isHtml }" v-html="day.html"></div>
                </details>
            </div>
    </section>
</template>

<style scoped>
.trip-program { scroll-margin-top: 110px; margin: 36px 0 24px; color: #434343; }
.trip-program__heading { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.trip-program h2 { font-size: clamp(24px, 3vw, 32px); line-height: 1.2; font-weight: 600; margin: 0; color: #434343; }
.trip-program__toggle { font: inherit; color: #fff; background: #63bed8; padding: 9px 16px; border-radius: 24px; border: 0; cursor: pointer; font-size: 14px; white-space: nowrap; text-transform: none; }
.trip-program__days { min-width: 0; }
.trip-program details { position: relative; padding-left: 36px; scroll-margin-top: 110px; }
.trip-program details::before { content: ''; position: absolute; left: 7px; top: 32px; bottom: -32px; border-left: 1px solid #d5d9d6; }
.trip-program details:last-child::before { display: none; }
.trip-program summary { list-style: none; display: flex; align-items: center; gap: 24px; padding: 20px 4px 20px 0; cursor: pointer; border-bottom: 1px solid #e6e8e2; }
.trip-program summary::before { content: ''; position: absolute; left: 1px; top: 26px; width: 13px; height: 13px; border: 1px solid #b7bfbc; border-radius: 50%; background: #fffef5; }
.trip-program summary::-webkit-details-marker { display: none; }
.trip-program details[open] summary { border-bottom-color: transparent; }
.trip-program details[open] summary::before { border-color: #ff6600; background: #ff6600; }
.trip-program__summary { display: flex; flex-direction: column; gap: 7px; flex: 1; min-width: 0; }
.trip-program__summary strong { font-size: 18px; font-weight: 600; line-height: 1.35; }
.trip-program details[open] .trip-program__summary strong { color: #c94e00; }
.trip-program__preview { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; max-width: 850px; font-size: 15px; line-height: 1.65; color: #687579; }
.trip-program__chevron { font-size: 24px; line-height: 1; color: #687579; }
.trip-program details[open] .trip-program__chevron { transform: rotate(180deg); color: #c94e00; }
.trip-program__content { max-width: 800px; padding: 0 16px 28px 0; line-height: 1.8; overflow-wrap: anywhere; font-size: 16px; }
.trip-program__content--plain { white-space: pre-line; }
.trip-program__content :deep(p) { margin: 0 0 16px; }
.trip-program__content :deep(p:last-child) { margin-bottom: 0; }
.trip-program__content :deep(img), .trip-program__content :deep(video), .trip-program__content :deep(iframe) { max-width: 100%; height: auto; border-radius: 12px; }
.trip-program__content :deep(table) { display: block; max-width: 100%; overflow-x: auto; }
.trip-program__content :deep(ul), .trip-program__content :deep(ol) { padding-left: 24px; }
.trip-program button:focus-visible, .trip-program summary:focus-visible { outline: 3px solid #ff6600; outline-offset: 4px; border-radius: 4px; }
@media (max-width: 700px) {
    .trip-program { margin-top: 28px; }
    .trip-program__heading { flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
    .trip-program details { padding-left: 27px; }
    .trip-program details::before { left: 5px; }
    .trip-program summary { padding: 20px 2px 20px 0; gap: 14px; }
    .trip-program summary::before { left: 0; width: 11px; height: 11px; }
    .trip-program__content { padding: 0 0 24px; font-size: 15px; }
    .trip-program__preview { font-size: 14px; }
}
@media print {
    .trip-program__toggle { display: none; }
    .trip-program details::details-content { content-visibility: visible; height: auto; }
}
</style>
