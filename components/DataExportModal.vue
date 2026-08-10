<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="export-overlay" role="dialog" aria-modal="true" aria-labelledby="export-title" @click.self="close">
        <section ref="dialogRef" class="export-sheet" tabindex="-1">
          <header class="export-header">
            <div>
              <p>Backup</p>
              <h2 id="export-title">匯出資料</h2>
            </div>
            <button class="icon-btn" type="button" aria-label="關閉匯出視窗" @click="close"><IconX /></button>
          </header>
          <p class="export-description">檔案只會下載到目前裝置，不會上傳到其他服務。</p>
          <button class="export-option" type="button" @click="exportJson">
            <strong>完整 JSON 備份</strong>
            <span>包含 {{ entries.length }} 筆交易、{{ accounts.length }} 個帳戶與 {{ budgetRules.length }} 筆預算規則</span>
          </button>
          <button class="export-option" type="button" @click="exportCsv">
            <strong>交易 CSV</strong>
            <span>適合使用 Excel、Google Sheets 或其他分析工具開啟</span>
          </button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import IconX from '~/components/icons/IconX.vue'
import { buildExpenseCsv } from '~/utils/dataExport'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const { entries } = storeToRefs(useExpensesStore())
const { accounts } = storeToRefs(useAccountsStore())
const { budgetRules } = storeToRefs(useBudgetStore())
const close = () => emit('update:open', false)
const dialogOpen = computed(() => props.open)
const { dialogRef } = useDialogAccessibility(dialogOpen, close)

const fileDate = () => toISODate(new Date()).replace(/-/g, '')
const download = (content: string, type: string, filename: string) => {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

const exportJson = () => {
  const backup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    expenses: entries.value,
    accounts: accounts.value,
    budgetRules: budgetRules.value,
  }
  download(JSON.stringify(backup, null, 2), 'application/json;charset=utf-8', `dinner-picker-backup-${fileDate()}.json`)
}

const exportCsv = () => {
  download(`\uFEFF${buildExpenseCsv(entries.value, accounts.value)}`, 'text/csv;charset=utf-8', `dinner-picker-expenses-${fileDate()}.csv`)
}
</script>

<style scoped>
.export-overlay {
  position: fixed;
  inset: 0;
  z-index: 1500;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.72);
}

.export-sheet {
  width: min(520px, 100%);
  display: grid;
  gap: 12px;
  padding: 20px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  box-shadow: var(--shadow-glow);
}

.export-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.export-header h2,
.export-header p {
  margin: 0;
}

.export-header p {
  color: var(--primary-light);
  font-family: var(--font-pixel);
  font-size: 11px;
}

.export-description {
  margin: 0 0 4px;
  color: var(--ink-light);
  font-size: 13px;
}

.export-option {
  display: grid;
  gap: 5px;
  padding: 16px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.export-option:hover {
  border-color: var(--primary-light);
  background: rgba(147, 51, 234, 0.18);
}

.export-option span {
  color: var(--ink-light);
  font-size: 12px;
  line-height: 1.5;
}

@media (max-width: 720px) {
  .export-overlay {
    align-items: end;
    padding: 0;
  }
}
</style>
