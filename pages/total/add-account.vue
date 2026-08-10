<template>
  <div class="add-account-page">
    <AppHeader title="新增帳戶" :is-expenses="true" back-to="/total/accounts" :hide-auth="!user">
    </AppHeader>

    <main class="expense-main">
      <AppEmptyState
        v-if="!user"
        title="請先登入"
        message="登入後才能建立並同步帳戶。"
      >
        <button class="btn primary" type="button" @click="signInWithGoogle('/total/add-account')">使用 Google 登入</button>
      </AppEmptyState>

      <div v-else class="panel add-panel">
        <div class="panel-head">
          <p class="panel-kicker">Account Setup</p>
          <h2>建立新帳戶</h2>
          <p>先設定名稱、類型與初始金額，後續可在帳戶管理調整。</p>
        </div>

        <form @submit.prevent="handleAdd" class="account-form">
          <label>
            <span>帳戶名稱</span>
            <input v-model="form.name" type="text" placeholder="例如：台新銀行" required>
          </label>
          <label>
            <span>類型</span>
            <select v-model="form.kind">
              <option value="bank">銀行</option>
              <option value="card">信用卡</option>
              <option value="cash">現金</option>
            </select>
          </label>
          <label>
            <span>{{ form.kind === 'card' ? '期初應付金額' : '初始金額' }} (NT$)</span>
            <input v-model.number="form.balance" type="number" min="0" step="1" placeholder="例如 10000" required>
            <small>{{ accountAmountHint }}</small>
          </label>
          <div class="form-actions">
            <button class="btn primary" type="submit">確認新增</button>
            <NuxtLink to="/total/accounts" class="btn">返回列表</NuxtLink>
          </div>
        </form>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)
const { signInWithGoogle } = authStore

const accountsStore = useAccountsStore()
const { addAccount } = accountsStore

const router = useRouter()
const { success, danger } = useToast()

const form = reactive({
  name: '',
  kind: 'bank' as 'bank' | 'cash' | 'card',
  balance: 0
})

const accountAmountHint = computed(() => {
  if (form.kind === 'card') return '填入目前尚未繳清的信用卡金額。'
  if (form.kind === 'cash') return '填入錢包目前實際持有的現金。'
  return '填入銀行帳戶目前可使用的餘額。'
})

const handleAdd = async () => {
  if (!user.value) {
    danger('請先登入')
    return
  }
  if (!form.name.trim()) return
  if (form.balance < 0) {
    danger('請輸入正確的初始金額')
    return
  }
  
  try {
    const result = await addAccount({
      id: generateUUID(),
      name: form.name.trim(),
      kind: form.kind,
      balance: Math.round(form.balance),
      createdAt: Date.now(),
      user_id: user.value.id
    })
    if (!result.ok) {
      danger(`新增失敗：${result.error || '請稍後再試'}`)
      return
    }
    success(result.syncStatus === 'pending' ? '帳戶已儲存在本機，等待同步' : '帳戶已新增')
    router.push('/total/accounts')
  } catch (e) {
    console.error(e)
    danger('新增失敗，請稍後再試')
  }
}

useHead({
  title: '新增帳戶｜今晚吃哪家？',
  meta: [
    { name: 'theme-color', content: '#05020A' }
  ]
})
</script>

<style scoped>
.add-account-page {
  display: grid;
  gap: 14px;
}

.add-panel {
  max-width: 680px;
  margin: 0 auto;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-strong);
  box-shadow: var(--shadow-sm);
}

.panel-head {
  display: grid;
  gap: 4px;
  margin-bottom: 14px;
}

.panel-head h2 {
  margin: 0;
  font-size: 20px;
  color: var(--ink);
}

.panel-head p {
  margin: 0;
  font-size: 13px;
  color: var(--ink-light);
}

.panel-kicker {
  font-family: var(--font-pixel);
  color: var(--primary);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.account-form {
  display: grid;
  gap: 14px;
}

.account-form label {
  display: grid;
  gap: 6px;
  font-weight: 600;
  font-size: 13px;
  color: var(--ink-light);
}

.account-form small {
  color: var(--ink-light);
  font-size: 11px;
  font-weight: 400;
}

.account-form input,
.account-form select {
  width: 100%;
  height: 46px;
  padding: 0 12px;
  font-family: var(--font-sans);
  font-size: 15px;
  border: 1px solid var(--border);
  border-radius: 0;
  background: rgba(255, 255, 255, 0.05);
  color: var(--ink);
  box-sizing: border-box;
  outline: none;
}

.account-form input:focus,
.account-form select:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(168, 85, 247, 0.2);
}
.account-form select option {
  background-color: #1a1025;
  color: #f0e6ff;
}
.account-form select option:checked {
  background-color: #4c1d95;
  color: #ffffff;
}


.form-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 8px;
}

.form-actions .btn {
  min-height: 44px;
}

@media (max-width: 720px) {
  .add-account-page {
    gap: 12px;
  }

  .add-panel {
    padding: 14px 12px;
  }

  .panel-head h2 {
    font-size: 18px;
  }

  .panel-head p {
    font-size: 12px;
  }
}
</style>
