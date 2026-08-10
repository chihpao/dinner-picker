<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="manager-overlay" role="dialog" aria-modal="true" aria-labelledby="restaurant-manager-title" @click.self="close">
        <section ref="dialogRef" class="manager-sheet" tabindex="-1">
          <header class="manager-header">
            <div>
              <p class="manager-kicker">Directory</p>
              <h2 id="restaurant-manager-title">管理{{ activeTab === 'restaurants' ? '餐廳' : '飲料' }}清單</h2>
            </div>
            <button class="icon-btn" type="button" aria-label="關閉清單管理" @click="close"><IconX /></button>
          </header>

          <form class="manager-form" @submit.prevent="addItem">
            <label>
              <span>名稱</span>
              <input v-model.trim="form.name" class="input" required maxlength="40" placeholder="例如：巷口便當">
            </label>
            <label>
              <span>訂購網址</span>
              <input v-model.trim="form.orderUrl" class="input" required type="url" placeholder="https://...">
            </label>
            <button class="btn primary" type="submit">新增到清單</button>
          </form>

          <div class="manager-list" aria-live="polite">
            <article v-for="item in processedItems" :key="item.id" class="manager-item">
              <div class="manager-item-main">
                <strong>{{ item.name }}</strong>
                <span>{{ isCustom(item.id) ? '自訂' : '內建' }}</span>
              </div>
              <div class="manager-actions">
                <button class="icon-btn" :class="{ favorite: isFavorite(item.id) }" type="button" :aria-label="`${isFavorite(item.id) ? '取消收藏' : '收藏'}${item.name}`" @click="toggleFavorite(item.id)">
                  <IconStar />
                </button>
                <button class="btn btn-sm" type="button" @click="hideItem(item.id)">暫時排除</button>
                <button v-if="isCustom(item.id)" class="icon-btn danger" type="button" :aria-label="`刪除${item.name}`" @click="removeCustomItem(item.id)"><IconTrash /></button>
              </div>
            </article>
          </div>

          <details v-if="hiddenItems.length" class="hidden-items">
            <summary>已排除 {{ hiddenItems.length }} 家</summary>
            <div class="hidden-list">
              <div v-for="item in hiddenItems" :key="item.id" class="hidden-row">
                <span>{{ item.name }}</span>
                <button class="btn btn-sm" type="button" @click="restoreItem(item.id)">恢復</button>
              </div>
            </div>
          </details>

          <p class="manager-note">收藏店家會優先排列；隨機推薦會避開最近三次抽中的店家，直到沒有其他選擇。</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import IconStar from '~/components/icons/IconStar.vue'
import IconTrash from '~/components/icons/IconTrash.vue'
import IconX from '~/components/icons/IconX.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const store = useRestaurantsStore()
const { activeTab, processedItems, hiddenItems } = storeToRefs(store)
const { addCustomItem, toggleFavorite, hideItem, restoreItem, removeCustomItem, isFavorite, isCustom } = store
const form = reactive({ name: '', orderUrl: '' })
const { danger, success } = useToast()
const dialogOpen = computed(() => props.open)
const close = () => emit('update:open', false)
const { dialogRef } = useDialogAccessibility(dialogOpen, close)

const addItem = () => {
  if (!addCustomItem(activeTab.value, form.name, form.orderUrl)) {
    danger('請輸入名稱與有效的 http/https 網址')
    return
  }
  form.name = ''
  form.orderUrl = ''
  success('已新增到清單')
}
</script>

<style scoped>
.manager-overlay {
  position: fixed;
  inset: 0;
  z-index: 1500;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.72);
}

.manager-sheet {
  width: min(720px, 100%);
  max-height: min(820px, calc(100vh - 32px));
  overflow: auto;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  box-shadow: var(--shadow-glow);
  padding: 20px;
}

.manager-header,
.manager-item,
.manager-actions,
.hidden-row {
  display: flex;
  align-items: center;
}

.manager-header,
.manager-item,
.hidden-row {
  justify-content: space-between;
}

.manager-header h2,
.manager-header p {
  margin: 0;
}

.manager-kicker {
  color: var(--primary-light);
  font-family: var(--font-pixel);
  font-size: 11px;
}

.manager-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) auto;
  align-items: end;
  gap: 10px;
  margin: 20px 0;
}

.manager-form label {
  display: grid;
  gap: 6px;
  color: var(--ink-light);
  font-size: 12px;
}

.manager-list,
.hidden-list {
  display: grid;
  gap: 8px;
}

.manager-item,
.hidden-row {
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
}

.manager-item-main {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.manager-item-main span {
  color: var(--ink-light);
  font-size: 11px;
}

.manager-actions {
  gap: 8px;
}

.manager-actions .icon-btn {
  color: var(--ink-light);
}

.manager-actions .icon-btn :deep(svg) {
  width: 18px;
  height: 18px;
}

.favorite {
  color: #facc15;
}

.favorite :deep(svg) {
  fill: currentColor;
}

.hidden-items {
  margin-top: 16px;
  color: var(--ink-light);
}

.hidden-items summary {
  cursor: pointer;
  margin-bottom: 10px;
}

.manager-note {
  margin: 16px 0 0;
  color: var(--ink-light);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 720px) {
  .manager-overlay {
    align-items: end;
    padding: 0;
  }

  .manager-sheet {
    max-height: 88vh;
    padding: 16px;
  }

  .manager-form {
    grid-template-columns: 1fr;
  }

  .manager-item {
    align-items: flex-start;
    flex-direction: column;
  }

  .manager-actions {
    width: 100%;
  }
}
</style>
