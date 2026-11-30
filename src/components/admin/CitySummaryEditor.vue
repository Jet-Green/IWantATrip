<script setup>
import { computed, ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'
import { resolveCitySummary } from '../../service/citySummaries'
import { saveCitySummary } from '../../service/cityHeroAdminService'
import LocationService from '../../service/LocationService'

const props = defineProps({ location: { type: Object, required: true }, disabled: Boolean })
const emit = defineEmits(['dirty', 'busy', 'saved'])
const editing = ref(false)
const draft = ref('')
const savedSummary = ref(props.location.summary || '')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const conflict = ref(false)
const summary = computed(() => resolveCitySummary(props.location._id, { ...props.location, summary: savedSummary.value }))
const count = computed(() => [...draft.value].length)
const dirty = computed(() => editing.value && draft.value !== summary.value)
watch(dirty, value => emit('dirty', value), { immediate: true })
watch(() => props.location, () => { savedSummary.value = props.location.summary || ''; editing.value = false; error.value = ''; notice.value = ''; conflict.value = false }, { immediate: true })
function edit() {
  draft.value = summary.value
  editing.value = true
  error.value = ''; notice.value = ''; conflict.value = false
}
function cancel() { editing.value = false; error.value = ''; conflict.value = false }
async function persist(value) {
  if (busy.value || props.disabled) return
  const id = props.location._id
  busy.value = true; emit('busy', true); error.value = ''; notice.value = ''
  try {
    const result = await saveCitySummary(id, value, savedSummary.value)
    savedSummary.value = result.summary
    emit('saved', { id, summary: result.summary })
    editing.value = false
    notice.value = value ? 'Описание сохранено.' : 'Восстановлено исходное описание.'
  } catch (err) {
    conflict.value = err.response?.status === 409
    error.value = conflict.value
      ? 'Описание изменено другим администратором. Черновик сохранён на экране. Загрузите актуальный текст перед повторным сохранением.'
      : err.response?.status === 401 || err.response?.status === 403
        ? 'Для сохранения нужен вход с правами администратора. Черновик оставлен на экране.'
        : 'Не удалось сохранить описание. Черновик оставлен на экране. Повторите попытку.'
  } finally { busy.value = false; emit('busy', false) }
}
async function reload() {
  busy.value = true; emit('busy', true)
  try {
    const { data } = await LocationService.fetchLocation(props.location._id)
    savedSummary.value = data.summary || ''
    conflict.value = false; error.value = ''
    notice.value = editing.value
      ? 'Актуальная версия загружена. Ваш черновик оставлен на экране; проверьте его перед сохранением.'
      : 'Актуальное описание загружено.'
  } catch { error.value = 'Не удалось загрузить актуальное описание. Повторите попытку.' }
  finally { busy.value = false; emit('busy', false) }
}
function reset() {
  Modal.confirm({ title: 'Восстановить исходное описание?', content: 'Сохранённый текст будет заменён исходным описанием города.', okText: 'Восстановить', cancelText: 'Отмена', onOk: () => persist('') })
}
</script>

<template>
  <section class="summary-editor" aria-labelledby="city-summary-title" data-testid="city-summary-editor">
    <div class="summary-heading">
      <div><h3 id="city-summary-title">Описание города</h3><p class="muted">Текст под названием города на главной странице</p></div>
      <a-button v-if="!editing" :disabled="disabled || busy" data-testid="city-summary-edit" @click="edit">Редактировать</a-button>
    </div>
    <template v-if="editing">
      <label for="city-summary-input" class="sr-only">Описание города</label>
      <a-textarea id="city-summary-input" v-model:value="draft" :auto-size="{ minRows: 4, maxRows: 12 }" :disabled="disabled || busy" data-testid="city-summary-input" />
      <p class="summary-hint" :class="{ invalid: count > 600 }">{{ count }} / 600 символов · 1–3 предложения о городе</p>
      <div class="summary-actions">
        <a-button type="primary" :loading="busy" :disabled="disabled || busy || conflict || !dirty || !draft.trim() || count > 600" data-testid="city-summary-save" @click="persist(draft.trim())">Сохранить</a-button>
        <a-button :disabled="disabled || busy" @click="cancel">Отмена</a-button>
        <a-button v-if="savedSummary" :disabled="disabled || busy || conflict" data-testid="city-summary-reset" @click="reset">Сбросить к исходному</a-button>
      </div>
    </template>
    <template v-else>
      <p class="summary-text" data-testid="city-summary-preview">{{ summary || 'Описание пока не добавлено.' }}</p>
      <a-button v-if="savedSummary" :disabled="disabled || busy" data-testid="city-summary-reset" @click="reset">Сбросить к исходному</a-button>
    </template>
    <a-alert v-if="error" type="error" show-icon :message="error" role="alert" />
    <a-button v-if="conflict" :disabled="busy || disabled" @click="reload">Загрузить актуальный текст</a-button>
    <a-alert v-if="notice" type="success" show-icon :message="notice" role="status" />
  </section>
</template>

<style scoped>
.summary-editor { padding: 24px; margin: 22px 0; border: 1px solid #deded6; border-radius: 18px; background: #fff; min-width: 0; }
.summary-heading, .summary-actions { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.summary-heading { margin-bottom: 16px; }
h3 { margin: 0 0 6px; font-size: 20px; }
.muted, .summary-hint { color: #777; font-size: 13px; margin: 0; }
.summary-hint { margin: 8px 0 16px; }
.summary-text { white-space: pre-line; overflow-wrap: anywhere; max-width: 780px; font-size: 16px; line-height: 1.65; margin-bottom: 16px; }
.summary-actions { justify-content: flex-start; }
.summary-editor :deep(.ant-alert) { margin-top: 16px; }
.summary-editor :deep(.ant-btn) { white-space: normal; height: auto; min-height: 40px; }
.invalid { color: #b42318; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
@media (max-width: 600px) { .summary-editor { padding: 18px 16px; } }
</style>
