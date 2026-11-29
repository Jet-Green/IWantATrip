<script setup>
defineProps({ state: String, kind: String, hasMarks: Boolean })
defineEmits(['retry'])
</script>

<template>
  <div class="trip-calendar-legend" :data-calendar-state="state" role="status" aria-live="polite" :aria-busy="state === 'loading'">
    <template v-if="state === 'ready'">
      <p><span class="trip-calendar-symbol" aria-hidden="true"></span> {{ kind === 'start' ? 'Отмечены даты выезда' : 'Отмечены даты окончания' }}</p>
      <p v-if="!hasMarks">По этим условиям дат нет.</p>
      <p>Сегодня и позже. Можно выбрать любой день.</p>
    </template>
    <p v-else-if="state === 'error'">Не удалось загрузить даты. <button type="button" @click="$emit('retry')">Повторить</button></p>
    <p v-else>Загружаем даты туров…</p>
  </div>
</template>

<style scoped>
.trip-calendar-legend { max-width: 264px; padding: 8px 12px; color: #52636b; font-size: 12px; line-height: 1.45; white-space: normal; }
p { margin: 0; }
p + p { margin-top: 4px; }
.trip-calendar-symbol { display: inline-block; width: 6px; height: 6px; margin: 0 5px 2px 0; border-radius: 50%; background: #17627d; }
button { padding: 0; border: 0; background: none; color: #17627d; font: inherit; text-decoration: underline; cursor: pointer; }
button:focus-visible { outline: 2px solid #227597; outline-offset: 2px; }
</style>
