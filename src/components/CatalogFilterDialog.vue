<script setup>
import { getCurrentInstance } from 'vue'
defineProps({ open: Boolean, title: String, summary: String, applyLabel: { type: String, default: 'Показать' }, hasFilters: Boolean, loading: Boolean })
const emit = defineEmits(['update:open', 'apply', 'reset'])
const formId = `catalog-filter-${getCurrentInstance().uid}`
</script>

<template>
  <a-row justify="center">
    <a-col :xs="24" :lg="12" :md="16" class="pa-16">
      <div class="catalog-filter-launcher">
        <button class="catalog-filter-button" type="button" aria-haspopup="dialog" :aria-expanded="open" @click="emit('update:open', true)">
          <MdiIcon name="magnify" size="22px" /><span>{{ summary }}</span>
        </button>
        <a-button v-if="hasFilters" type="primary" shape="circle" aria-label="Сбросить фильтры" :disabled="loading" @click="emit('reset')"><MdiIcon name="close" /></a-button>
        <slot name="launcher-extra" />
      </div>
    </a-col>
  </a-row>
  <a-modal :open="open" :title="title" :width="560" wrap-class-name="catalog-filter-modal" @update:open="emit('update:open', $event)">
    <form :id="formId" class="catalog-filter-form" @submit.prevent="!loading && emit('apply')"><slot /></form>
    <template #footer>
      <div class="catalog-filter-footer">
        <a-button :disabled="loading" @click="emit('reset')">Сбросить</a-button>
        <a-button type="primary" html-type="submit" :form="formId" :loading="loading" class="catalog-filter-apply">{{ applyLabel }}</a-button>
      </div>
    </template>
  </a-modal>
</template>

<style scoped>
.catalog-filter-launcher { display:flex; align-items:center; gap:8px; padding:10px; background:#239fca; border-radius:12px; }
.catalog-filter-button { display:flex; align-items:center; gap:10px; width:100%; min-height:44px; padding:10px 12px; border:0; border-radius:8px; background:white; color:#36464f; text-align:left; text-transform:none; font:inherit; cursor:pointer; }
.catalog-filter-button span { min-width:0; overflow-wrap:anywhere; }
.catalog-filter-button:focus-visible { outline:2px solid #227597; outline-offset:3px; }
.catalog-filter-form { display:grid; gap:20px; padding:2px 0; }
.catalog-filter-form :deep(.catalog-filter-field) { min-width:0; }
.catalog-filter-form :deep(.catalog-filter-label) { display:flex; align-items:center; gap:8px; margin:0 0 10px; color:#263c46; font-size:15px; font-weight:600; line-height:1.4; }
.catalog-filter-form :deep(.ant-select), .catalog-filter-form :deep(.ant-input-number) { width:100%; }
.catalog-filter-form :deep(.ant-input-affix-wrapper), .catalog-filter-form :deep(.ant-select-selector), .catalog-filter-form :deep(.ant-picker), .catalog-filter-form :deep(.catalog-filter-control) { min-height:44px; border-radius:8px; }
.catalog-filter-form :deep(.ant-select-selection-item), .catalog-filter-form :deep(.ant-select-selection-placeholder) { line-height:42px !important; }
.catalog-filter-form :deep(input) { font-size:16px; }
.catalog-filter-form :deep(.catalog-filter-hint) { margin:8px 0 0; color:#65757c; font-size:13px; line-height:1.5; }
.catalog-filter-form :deep(.catalog-filter-error) { margin:8px 0 0; color:#b42318; font-size:13px; line-height:1.5; }
.catalog-filter-footer { display:flex; justify-content:space-between; gap:12px; padding-top:8px; }
.catalog-filter-footer :deep(.ant-btn) { min-width:0; min-height:42px; margin-inline-start:0; padding-inline:14px; border-radius:18px; font-size:14px; text-transform:none; }
.catalog-filter-footer :deep(.ant-btn + .ant-btn) { margin-left:0 !important; margin-inline-start:0 !important; }
.catalog-filter-apply { min-width:170px; }
:global(.catalog-filter-modal .ant-modal) { top:16px; max-width:calc(100vw - 24px); padding-bottom:16px; }
:global(.catalog-filter-modal .ant-modal-content) { display:flex; flex-direction:column; max-height:calc(100vh - 32px); max-height:calc(100dvh - 32px); }
:global(.catalog-filter-modal .ant-modal-header), :global(.catalog-filter-modal .ant-modal-footer) { flex-shrink:0; }
:global(.catalog-filter-modal .ant-modal-body) { min-height:0; overflow-y:auto; }
@media (max-width:420px) {
  .catalog-filter-form { gap:16px; }
  .catalog-filter-footer { gap:8px; padding-top:0; }
  .catalog-filter-apply { flex:1; min-width:0; }
  :global(.catalog-filter-modal .ant-modal-content) { padding:20px 16px 16px; }
  :global(.catalog-filter-modal .ant-modal-header) { margin-bottom:16px; }
  :global(.catalog-filter-modal .ant-modal-footer) { margin-top:16px; }
}
@media (max-width:360px) {
  .catalog-filter-footer { flex-direction:column-reverse; }
  .catalog-filter-footer :deep(.ant-btn) { width:100%; flex:auto; }
}
</style>
