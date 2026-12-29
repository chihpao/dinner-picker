<template>
  <section class="panel">
    <div v-if="user && entries.length" class="list-toolbar">
      <div class="toolbar-primary">
        <label class="search-box">
          <span class="sr-only">搜尋記帳紀錄</span>
          <input v-model.trim="searchQuery" type="search" placeholder="搜尋備註、帳戶、日期或金額" aria-describedby="transaction-search-help">
        </label>
        <button ref="filterToggleRef" class="btn filter-toggle" type="button" @click="filtersExpanded = !filtersExpanded" :aria-expanded="filtersExpanded">
          篩選<span v-if="hasActiveFilters" class="active-filter-dot"></span>
        </button>
      </div>
      <p id="transaction-search-help" class="search-help">可用空格組合條件，例如：午餐 260</p>
      <div class="quick-filters" aria-label="快速篩選">
        <button type="button" :class="{ active: quickRange === 'week' }" :aria-pressed="quickRange === 'week'" @click="setQuickRange('week')">本週</button>
        <button type="button" :class="{ active: quickRange === 'month' }" :aria-pressed="quickRange === 'month'" @click="setQuickRange('month')">本月</button>
        <button type="button" :class="{ active: filterType === 'zibao' }" :aria-pressed="filterType === 'zibao'" @click="toggleTypeFilter('zibao')">孜保</button>
        <button type="button" :class="{ active: filterType === 'zi' }" :aria-pressed="filterType === 'zi'" @click="toggleTypeFilter('zi')">保代墊</button>
        <button type="button" :class="{ active: filterSettlement === 'unsettled' }" :aria-pressed="filterSettlement === 'unsettled'" @click="toggleUnsettled">未結算</button>
      </div>
      <div v-if="filtersExpanded" class="filter-panel">
        <select v-model="filterType" class="filter-select" aria-label="收支類型">
          <option value="all">全部類型</option>
          <option value="expense">支出</option>
          <option value="income">收入</option>
          <option value="zibao">孜保</option>
          <option value="zi">保代墊</option>
          <option value="transfer">轉帳</option>
        </select>
        <select v-model="filterCategory" class="filter-select filter-category" aria-label="支出類別">
          <option value="all">全部類別</option>
          <option v-for="cat in EXPENSE_CATEGORIES" :key="cat.value" :value="cat.value">
            {{ cat.label }}
          </option>
        </select>
        <label class="account-filter">
          <span>涉及帳戶</span>
          <select v-model="filterAccount" class="filter-select" aria-label="涉及帳戶">
            <option value="all">全部帳戶</option>
            <option v-for="account in accounts" :key="account.id" :value="'id:' + account.id">{{ account.name }}</option>
            <option value="unassigned">未指定帳戶</option>
          </select>
        </label>
        <div class="filter-amounts">
          <label><span>最低金額</span><input v-model.trim="minAmount" type="text" inputmode="decimal" maxlength="16" class="filter-select" placeholder="不限" :aria-invalid="!amountRange.valid" aria-describedby="amount-range-help"></label>
          <label><span>最高金額</span><input v-model.trim="maxAmount" type="text" inputmode="decimal" maxlength="16" class="filter-select" placeholder="不限" :aria-invalid="!amountRange.valid" aria-describedby="amount-range-help"></label>
          <p id="amount-range-help" :class="{ 'range-error': !amountRange.valid }" role="status">{{ amountRange.valid ? '以每筆交易的絕對金額篩選（含收入）' : '請輸入非負金額，最低不得高於最高。' }}</p>
        </div>
        <div class="filter-dates">
          <label><span>開始日期</span><input v-model="startDate" type="date" class="filter-select date-input" :aria-invalid="!validDateRange" aria-describedby="date-range-status"></label>
          <span class="date-sep">～</span>
          <label><span>結束日期</span><input v-model="endDate" type="date" class="filter-select date-input" :aria-invalid="!validDateRange" aria-describedby="date-range-status"></label>
        </div>
        <div class="date-range-tools">
          <p id="date-range-status" role="status" :class="{ 'range-error': !validDateRange }">{{ !validDateRange ? '開始日期不可晚於結束日期。' : dateSpan ? `共 ${dateSpan} 天 · 可切換等長期間` : '設定起迄日期即可比較等長期間。' }}</p>
          <button v-if="!validDateRange && startDate && endDate" type="button" class="btn" @click="swapDates">交換起迄日期</button>
          <template v-else-if="dateSpan">
            <button type="button" class="btn" @click="moveDates(-1)">上一期間</button>
            <button type="button" class="btn" @click="moveDates(1)">下一期間</button>
          </template>
        </div>
        <button v-if="hasActiveFilters" @click="resetFilters" class="btn btn-sm reset-btn" type="button" aria-label="清除所有篩選">
          <IconX class="w-3 h-3" /><span>清除</span>
        </button>
      </div>
      <div v-if="hasActiveFilters" class="active-filter-line" aria-label="已套用的篩選">
        <button v-for="chip in activeFilterChips" :key="chip.key" type="button"
          class="filter-chip" :aria-label="`移除篩選：${chip.label}`" @click="clearFilter(chip.key)">
          <span>{{ chip.label }}</span><span aria-hidden="true">×</span>
        </button>
        <button type="button" class="filter-chip clear-all" @click="clearAllChips">全部清除</button>
      </div>
      <div class="visible-cashflow" aria-label="目前篩選的收支摘要">
        <div class="cashflow-heading"><strong>目前篩選收支</strong><span>實際記帳金額 · 不含轉帳</span></div>
        <div class="cashflow-figures" aria-live="polite">
          <div><span>支出</span><strong data-testid="visible-expenses">{{ formatCurrency(visibleCashflow.expense) }}</strong></div>
          <div><span>收入</span><strong data-testid="visible-income">{{ formatCurrency(visibleCashflow.income) }}</strong></div>
          <div class="net-figure"><span>淨現金流</span><strong data-testid="visible-net">{{ formatCurrency(getCashflowNet(visibleCashflow)) }}</strong></div>
        </div>
      </div>
      <details v-if="priorPeriod && amountRange.valid" class="period-compare">
        <summary>同條件比較上一期間 <span>{{ priorPeriod.start }} 至 {{ priorPeriod.end }}</span></summary>
        <p>等長日期區間，保留其他篩選（含搜尋），不含轉帳；比較已載入紀錄。</p>
        <div class="period-compare-grid" aria-live="polite">
          <div><span>指標</span><span>目前</span><span>上一期</span><span>差額</span></div>
          <div v-for="row in periodRows" :key="row.label"><strong>{{ row.label }}</strong><span>{{ formatCurrency(row.current) }}</span><span>{{ formatCurrency(row.prior) }}</span><strong :data-testid="'period-delta-' + row.key">{{ row.delta > 0 ? '+' : '' }}{{ formatCurrency(row.delta) }}</strong></div>
        </div>
        <div class="delta-viz" aria-label="收支差額圖，左為減少，右為增加">
          <div class="delta-viz-axis"><span>減少</span><span>0</span><span>增加</span></div>
          <div v-for="row in periodRows" :key="row.key" class="delta-viz-row">
            <span>{{ row.label }}</span>
            <div class="delta-track" aria-hidden="true"><span class="delta-axis"></span><span class="delta-bar" :class="row.delta < 0 ? 'negative' : 'positive'" :style="{ width: signedDeltaWidth(row.delta,periodRows.map(item => item.delta)) + '%' }"></span></div>
            <strong>{{ row.delta > 0 ? '+' : '' }}{{ formatCurrency(row.delta) }}</strong>
          </div>
        </div>
      </details>
      <div class="result-sort-line">
        <div class="result-selection">
          <span class="result-count" role="status" aria-live="polite">顯示 {{ sortedEntries.length }} / {{ totalTransactionCount }} 筆交易<span v-if="selectedCount"> · 已選 {{ selectedCount }} 筆</span></span>
          <button v-if="sortedEntries.length" type="button" class="btn visible-selection" :disabled="loading" :aria-pressed="allSelected" @click="toggleSelectAll">{{ allSelected ? '取消全選' : '全選目前結果' }}</button>
        </div>
        <label class="sort-field"><span>排序</span><select v-model="sortChoice" aria-label="交易排序">
          <option value="date:desc">最新日期</option><option value="date:asc">最早日期</option>
          <option value="amount:desc">金額由高到低</option><option value="amount:asc">金額由低到高</option>
          <option value="sub_type:desc">類型（降冪）</option><option value="sub_type:asc">類型（升冪）</option>
          <option value="category:desc">類別（降冪）</option><option value="category:asc">類別（升冪）</option>
          <option value="account_id:desc">帳戶（降冪）</option><option value="account_id:asc">帳戶（升冪）</option>
          <option value="note:desc">備註（降冪）</option><option value="note:asc">備註（升冪）</option>
        </select></label>
      </div>
      <div v-if="selectedCount" class="selected-cashflow" aria-label="已選交易收支" aria-live="polite">
        <div class="selected-cashflow-heading"><strong>已選 {{ selectedCount }} 筆的小計</strong><span>僅目前結果 · 不含轉帳</span></div>
        <div class="selected-cashflow-figures">
          <div><span>選取支出</span><strong data-testid="selected-expense">{{ formatCurrency(selectedCashflow.expense) }}</strong></div>
          <div><span>選取收入</span><strong data-testid="selected-income">{{ formatCurrency(selectedCashflow.income) }}</strong></div>
          <div class="net-figure"><span>選取淨流量</span><strong data-testid="selected-net">{{ formatCurrency(getCashflowNet(selectedCashflow)) }}</strong></div>
        </div>
      </div>
    </div>

    <div v-if="user && !accounts.length" class="account-notice">
      <span>目前沒有帳戶，既有紀錄仍會正常顯示為未指定帳戶。</span>
      <NuxtLink to="/total/add-account" class="btn btn-sm">新增帳戶</NuxtLink>
    </div>
    
    <AppEmptyState 
      v-if="!user" 
      title="需要登入" 
      message="請先登入再查看/管理您的記帳紀錄。"
    >
      <template #icon>
        <IconTarget style="width: 64px; height: 64px; color: var(--border)" />
      </template>
      <button class="btn primary" type="button" @click="signInWithGoogle('/total')">使用 Google 登入</button>
    </AppEmptyState>

    <AppEmptyState 
      v-else-if="!entries.length"
      title="尚無記帳紀錄"
      message="新增第一筆支出、收入或轉帳，開始掌握金流。"
    >
      <NuxtLink to="/total/entry" class="btn primary">
        新增記帳
      </NuxtLink>
    </AppEmptyState>

    <AppEmptyState
      v-else-if="sortedEntries.length === 0"
      title="找不到符合條件的紀錄"
      message="請調整搜尋文字或清除篩選條件。"
    >
      <button class="btn primary" type="button" @click="resetFilters">清除篩選</button>
    </AppEmptyState>
    
    <div v-else class="expense-list-container">
      <div class="expense-list-header">
        <div class="header-cell checkbox-cell">
          <label class="custom-checkbox">
            <input type="checkbox" :checked="allSelected" aria-label="全選目前顯示的交易" :indeterminate.prop="selectedCount > 0 && !allSelected" @change="toggleSelectAll" :disabled="!entries.length || loading">
            <span class="checkmark"></span>
          </label>
        </div>
        <div class="header-cell">
          <button @click="toggleSort('date')" type="button" class="sort-btn">
            <span>日期</span>
            <span class="sort-icon">{{ getSortArrow('date') }}</span>
          </button>
        </div>
        <div class="header-cell text-right">
          <button @click="toggleSort('amount')" type="button" class="sort-btn right">
            <span>金額</span>
            <span class="sort-icon">{{ getSortArrow('amount') }}</span>
          </button>
        </div>
        <div class="header-cell">
          <button @click="toggleSort('sub_type')" type="button" class="sort-btn">
            <span>類型</span>
            <span class="sort-icon">{{ getSortArrow('sub_type') }}</span>
          </button>
        </div>
        <div class="header-cell">
          <button @click="toggleSort('category')" type="button" class="sort-btn">
            <span>類別</span>
            <span class="sort-icon">{{ getSortArrow('category') }}</span>
          </button>
        </div>
        <div class="header-cell">
          <button @click="toggleSort('account_id')" type="button" class="sort-btn">
            <span>帳戶</span>
            <span class="sort-icon">{{ getSortArrow('account_id') }}</span>
          </button>
        </div>
        <div class="header-cell">
          <button @click="toggleSort('note')" type="button" class="sort-btn">
            <span>備註</span>
            <span class="sort-icon">{{ getSortArrow('note') }}</span>
          </button>
        </div>
        <div class="header-cell text-center">動作</div>
      </div>

      <div class="expense-list">
        <template v-if="loading">
          <div v-for="i in 5" :key="i" class="entry-card skeleton-row">
            <div class="cell checkbox-cell"><AppSkeleton width="18px" height="18px" /></div>
            <div class="cell compact-main"><AppSkeleton width="80%" height="20px" /></div>
            <div class="cell date-cell"><AppSkeleton width="100%" height="16px" /></div>
            <div class="cell amount-cell"><AppSkeleton width="60px" height="16px" /></div>
            <div class="cell type-cell"><AppSkeleton width="40px" height="16px" /></div>
            <div class="cell category-cell"><AppSkeleton width="40px" height="16px" /></div>
            <div class="cell account-cell"><AppSkeleton width="60px" height="16px" /></div>
            <div class="cell note-cell"><AppSkeleton width="100%" height="16px" /></div>
            <div class="cell actions-cell"><AppSkeleton width="36px" height="36px" /></div>
          </div>
        </template>
        <TransitionGroup name="list-cursed" tag="div" class="expense-list-transition-wrapper">
          <article 
            v-for="entry in sortedEntries" 
            :key="entry.id" 
            class="entry-card"
            :class="{ 'selected': isSelected(entry.id) }"
          >
            <div class="cell checkbox-cell">
              <label class="custom-checkbox">
                <input type="checkbox" :checked="isSelected(entry.id)" @change="toggleSelect(entry.id)">
                <span class="checkmark"></span>
              </label>
            </div>

            <div class="cell compact-main" :title="entry.note">
              <span class="compact-date">{{ formatDate(entry.date) }}</span>
              <span class="type-badge compact-type" :class="typeClass(entry)">
                {{ typeLabel(entry) }}
              </span>
              <span v-if="entry.category" class="category-badge compact-category">
                {{ categoryLabel(entry.category) }}
              </span>
              <span v-if="entry.settled_at" class="settled-badge">已結算</span>
              <span 
                class="compact-note" 
                :class="{ 'is-expanded': isExpanded(entry.id) }"
                @click.stop="toggleExpand(entry.id)"
              >
                {{ entry.note || '—' }}
              </span>
            </div>

            <div class="cell date-cell">
              <span class="entry-date">{{ formatDate(entry.date) }}</span>
            </div>

            <div class="cell amount-cell text-right">
              <span class="entry-amount" :class="entry.amount < 0 ? 'text-success' : ''">
                {{ formatCurrency(Math.abs(entry.amount)) }}
              </span>
              <span v-if="entry.amount < 0" class="badge-income">收</span>
            </div>

            <div class="cell type-cell">
              <span class="type-badge" :class="typeClass(entry)">
                {{ typeLabel(entry) }}
              </span>
              <span v-if="entry.settled_at" class="settled-badge">已結算</span>
            </div>

            <div class="cell category-cell">
              <span v-if="entry.category" class="category-badge">
                {{ categoryLabel(entry.category) }}
              </span>
            </div>
            
            <div class="cell account-cell">
              {{ accountLabel(entry.account_id) }}
            </div>
            
            <div class="cell note-cell" :title="entry.note">
              {{ entry.note }}
            </div>
            
            <div class="cell actions-cell text-center">
              <button v-if="!isTransferEntry(entry)" class="icon-btn" @click="repeatEntry(entry)" type="button" title="再記一次" :aria-label="`再次記錄 ${formatDate(entry.date)} ${formatCurrency(Math.abs(entry.amount))}`">
                <IconRepeat />
              </button>
              <button class="icon-btn" @click="startEdit(entry)" type="button" title="編輯" :aria-label="`編輯 ${formatDate(entry.date)} ${formatCurrency(Math.abs(entry.amount))} 紀錄`">
                <IconEdit />
              </button>
            </div>
          </article>
        </TransitionGroup>
      </div>
    </div>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="bulkModalOpen" class="bottom-sheet-overlay" @click.self="closeBulkDelete" role="dialog" aria-modal="true" aria-labelledby="bulk-delete-title">
          <div ref="bulkDialogRef" class="bottom-sheet" tabindex="-1">
            <div class="bottom-sheet-handle"></div>
            <div class="modal-header">
              <h3 id="bulk-delete-title" class="text-danger">刪除記帳紀錄</h3>
            </div>
            <div class="modal-content">
              <p>確定要刪除選取的 {{ selectedCount }} 筆紀錄嗎？此操作無法復原。</p>
              <div class="modal-actions">
                <button class="btn danger" @click="confirmBulkDelete" type="button">是，刪除</button>
                <button class="btn" @click="closeBulkDelete" type="button">否，取消</button>
              </div>
            </div>
          </div>
        </div>
      </transition>

      <transition name="fade">
        <div v-if="bulkEditModalOpen" class="bottom-sheet-overlay" @click.self="closeBulkEdit" role="dialog" aria-modal="true" aria-labelledby="bulk-edit-title">
          <div ref="bulkEditDialogRef" class="bottom-sheet" tabindex="-1">
            <div class="bottom-sheet-handle"></div>
            <div class="modal-header">
              <h3 id="bulk-edit-title">批次修改</h3>
            </div>
            <div class="modal-content">
              <p>可修改 {{ bulkEditableEntries.length }} 筆一般紀錄。</p>
              <p v-if="bulkSkippedCount" class="bulk-edit-note">另有 {{ bulkSkippedCount }} 筆轉帳或已結算紀錄會保持不變。</p>
              <label class="bulk-edit-field">
                <span>帳戶</span>
                <select v-model="bulkEditForm.account_id" class="input">
                  <option value="__unchanged__">保持原帳戶</option>
                  <option value="__unassigned__">改為未指定</option>
                  <option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.name }}</option>
                </select>
              </label>
              <label class="bulk-edit-field">
                <span>支出類別</span>
                <select v-model="bulkEditForm.category" class="input">
                  <option value="__unchanged__">保持原類別</option>
                  <option value="__clear__">清除類別</option>
                  <option v-for="category in EXPENSE_CATEGORIES" :key="category.value" :value="category.value">{{ category.label }}</option>
                </select>
              </label>
              <div class="modal-actions">
                <button class="btn primary" type="button" :disabled="!canSubmitBulkEdit || bulkEditing" @click="confirmBulkEdit">{{ bulkEditing ? '更新中...' : '套用修改' }}</button>
                <button class="btn" type="button" :disabled="bulkEditing" @click="closeBulkEdit">取消</button>
              </div>
            </div>
          </div>
        </div>
      </transition>

      <transition name="fade">
        <div v-if="zibaoSettleModalOpen" class="bottom-sheet-overlay" @click.self="closeSettleModal" role="dialog" aria-modal="true" aria-labelledby="settlement-title">
          <div ref="settlementDialogRef" class="bottom-sheet" tabindex="-1">
            <div class="bottom-sheet-handle"></div>
            <div class="modal-header">
              <h3 id="settlement-title">孜保結算</h3>
            </div>
            <div class="modal-content">
              <p class="settlement-description">
                原始支出會完整保留，系統會在收款日新增對應的結算收入，確保歷史金流可追溯。
              </p>
              <div class="settlement-period">
                <label><span>結算開始日</span><input type="date" v-model="settleStartDate" class="input"></label>
                <span>～</span>
                <label><span>結算結束日</span><input type="date" v-model="settleEndDate" class="input"></label>
              </div>

              <label class="settlement-date-field">
                <span>實際收款日期</span>
                <input type="date" v-model="settlementDate" class="input">
              </label>

              <div class="settlement-preview">
                <template v-if="unsettledSettlementEntries.length > 0">
                  <div><span>孜保原始支出</span><strong>{{ formatCurrency(settleZibaoOriginal) }}</strong></div>
                  <div><span>個人負擔</span><strong>{{ formatCurrency(settleZibaoPersonal) }}</strong></div>
                  <div><span>保代墊應收</span><strong>{{ formatCurrency(settleZiReceivable) }}</strong></div>
                  <div class="settlement-total"><span>本次應向孜收</span><strong>{{ formatCurrency(settleTotalReceivable) }}</strong></div>
                </template>
                <p v-else class="settlement-empty">
                  此期間沒有需要結算的孜保支出或保代墊
                </p>
              </div>

              <div class="modal-actions">
                <button class="btn primary" @click="confirmZibaoSettlement" type="button" :disabled="unsettledSettlementEntries.length === 0 || isSettling">
                  {{ isSettling ? '結算中...' : '確認結算' }}
                </button>
                <button class="btn" @click="closeSettleModal" type="button" :disabled="isSettling">取消</button>
              </div>

              <section class="settlement-history" aria-labelledby="settlement-history-title">
                <h4 id="settlement-history-title">結算歷史</h4>
                <p v-if="!settlementGroups.length" class="settlement-empty">尚無結算紀錄</p>
                <article v-for="group in settlementGroups" :key="group.id" class="settlement-history-card">
                  <div>
                    <strong>{{ formatCurrency(group.amount) }}</strong>
                    <span>{{ group.count }} 筆｜收款日 {{ group.receivedDate }}</span>
                    <small>{{ group.settledLabel }}</small>
                  </div>
                  <div v-if="undoCandidateId === group.id" class="undo-confirm">
                    <button class="btn btn-sm danger" type="button" :disabled="undoingGroupId === group.id" @click="confirmUndoSettlement(group.id)">{{ undoingGroupId === group.id ? '撤銷中...' : '確認撤銷' }}</button>
                    <button class="btn btn-sm" type="button" :disabled="Boolean(undoingGroupId)" @click="undoCandidateId = ''">取消</button>
                  </div>
                  <button v-else class="btn btn-sm" type="button" :disabled="Boolean(undoingGroupId)" @click="undoCandidateId = group.id">撤銷</button>
                </article>
              </section>
            </div>
          </div>
        </div>
      </transition>

      <transition name="fade">
        <ExpenseEditModal
          v-if="editingId"
          :entry="editingEntry"
          @close="cancelEdit"
          @deleted="onEntryDeleted"
        />
      </transition>

      <Transition name="selection-bar">
        <div v-if="selectedCount > 0" class="selection-bar glass">
          <div class="selection-info">
            <span class="selection-count">{{ selectedCount }}</span>
            <span class="selection-text">筆選取中</span>
          </div>
          <div class="selection-actions">
            <button class="selection-btn cancel" @click="selectedIds = new Set()" type="button">取消</button>
            <button class="selection-btn edit" @click="openBulkEdit" type="button">
              <IconBatchEdit />
              <span>修改</span>
            </button>
            <button class="selection-btn delete" @click="openBulkDelete" type="button">
              <IconTrash />
              <span>刪除</span>
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import type { ExpenseEntry } from '~/stores/expenses'
import { EXPENSE_CATEGORIES } from '~/stores/expenses'
import ExpenseEditModal from '~/components/ExpenseEditModal.vue'
import IconEdit from '~/components/icons/IconEdit.vue'
import IconTrash from '~/components/icons/IconTrash.vue'
import IconX from '~/components/icons/IconX.vue'
import IconTarget from '~/components/icons/IconTarget.vue'
import IconRepeat from '~/components/icons/IconRepeat.vue'
import IconBatchEdit from '~/components/icons/IconBatchEdit.vue'
import { useExpenseFilters } from '~/composables/useExpenseFilters'
import { useToast } from '~/composables/useToast'
import { isTransferEntry, formatCurrency, formatDate, toISODate, startOfWeek, vibrate } from '~/utils'
import { compareCashflow, signedDeltaWidth, allocateHalfShares, calculateVisibleCashflow, getCashflowNet, calculateSelectedCashflow, matchesAccountFilter, parseAmountRange, matchesAmountRange, matchesTransactionSearch, dateRangeIsValid, shiftDateRange, visibleSelectionIds } from '~/utils/expenseLogic'

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)
const { signInWithGoogle } = authStore

const accountsStore = useAccountsStore()
const { accounts } = storeToRefs(accountsStore)

const expensesStore = useExpensesStore()
const { entries, loading } = storeToRefs(expensesStore)
const { deleteEntries, updateEntries, settleEntries, undoSettlement } = expensesStore

const { success, danger } = useToast()
const router = useRouter()

const editingId = ref<string | null>(null)
const editingEntry = computed(() => entries.value.find(e => e.id === editingId.value) || null)
const bulkModalOpen = ref(false)
const bulkEditModalOpen = ref(false)
const filtersExpanded = ref(false)
const filterToggleRef = ref<HTMLButtonElement | null>(null)
const selectedIds = ref<Set<string>>(new Set())
const sortKey = ref<'date' | 'amount' | 'account_id' | 'note' | 'sub_type' | 'category'>('date')
const sortOrder = ref<'asc' | 'desc'>('desc')
const sortChoice = computed({
  get: () => `${sortKey.value}:${sortOrder.value}`,
  set: (choice: string) => {
    const [key, order] = choice.split(':')
    if (key && ['date', 'amount', 'account_id', 'note', 'sub_type', 'category'].includes(key) && (order === 'asc' || order === 'desc')) {
      sortKey.value = key as typeof sortKey.value
      sortOrder.value = order
    }
  }
})
const {
  searchQuery,
  filterType,
  filterCategory,
  filterAccount,
  filterSettlement,
  minAmount,
  maxAmount,
  startDate,
  endDate,
  resetFilters,
  hasActiveFilters
} = useExpenseFilters()

const typeClass = (entry: ExpenseEntry) => {
  if (isTransferEntry(entry)) return 'type-transfer'
  if (entry.sub_type === 'zibao') return 'type-zibao'
  if (entry.sub_type === 'zi') return 'type-zi'
  return 'type-general'
}

const typeLabel = (entry: ExpenseEntry) => {
  if (isTransferEntry(entry)) return '轉帳'
  if (entry.sub_type === 'zibao') return '孜保'
  if (entry.sub_type === 'zi') return '保代墊'
  return '一般'
}

const categoryLabel = (category?: string | null) => {
  if (!category) return ''
  return EXPENSE_CATEGORIES.find(c => c.value === category)?.label || category
}

const collapseTransferEntries = (list: ExpenseEntry[]) => {
  const seenGroups = new Set<string>()
  return list.reduce<ExpenseEntry[]>((result, entry) => {
    if (!isTransferEntry(entry) || !entry.transfer_group_id) {
      result.push(entry)
      return result
    }
    if (seenGroups.has(entry.transfer_group_id)) return result
    seenGroups.add(entry.transfer_group_id)
    const pair = entries.value.filter(candidate => candidate.transfer_group_id === entry.transfer_group_id)
    const outgoing = pair.find(candidate => candidate.amount > 0) ?? entry
    const incoming = pair.find(candidate => candidate.amount < 0)
    result.push({
      ...outgoing,
      amount: Math.abs(outgoing.amount),
      note: incoming
        ? `${accountLabel(outgoing.account_id)} → ${accountLabel(incoming.account_id)}`
        : outgoing.note,
    })
    return result
  }, [])
}

const validDateRange = computed(() => dateRangeIsValid(startDate.value,endDate.value))
const dateSpan = computed(() => validDateRange.value && startDate.value && endDate.value ? Math.round((Date.parse(endDate.value)-Date.parse(startDate.value))/86400000)+1 : 0)
const swapDates = () => {
  const first = startDate.value
  startDate.value = endDate.value
  endDate.value = first
}
const moveDates = (direction: -1 | 1) => {
  const next = shiftDateRange(startDate.value,endDate.value,direction)
  if (next) { startDate.value = next.start; endDate.value = next.end }
}
const amountRange = computed(() => parseAmountRange(minAmount.value, maxAmount.value))
const nonDateFilteredEntries = computed(() => {
  let list = [...entries.value]

  if (filterType.value !== 'all') {
    list = list.filter((entry) => {
      if (filterType.value === 'transfer') return isTransferEntry(entry)
      if (filterType.value === 'zibao') return entry.sub_type === 'zibao' && !isTransferEntry(entry)
      if (filterType.value === 'zi') return entry.sub_type === 'zi' && !isTransferEntry(entry)
      if (filterType.value === 'income') return entry.amount < 0 && !isTransferEntry(entry)
      if (filterType.value === 'expense') return entry.amount >= 0 && !isTransferEntry(entry)
      return true
    })
  }

  if (filterAccount.value !== 'all') list = list.filter(entry => matchesAccountFilter(entry.account_id, filterAccount.value, accounts.value.map(account => account.id)))

  if (filterCategory.value !== 'all') {
    list = list.filter((entry) => (entry.category ?? '') === filterCategory.value)
  }

  if (filterSettlement.value === 'unsettled') {
    list = list.filter(entry =>
      (entry.sub_type === 'zibao' || entry.sub_type === 'zi') &&
      entry.amount > 0 &&
      !entry.settled_at &&
      !isTransferEntry(entry)
    )
  }

  if (minAmount.value || maxAmount.value) list = list.filter(entry => matchesAmountRange(entry.amount, amountRange.value))

  const keyword = searchQuery.value.toLowerCase()
  if (!keyword) return list

  return list.filter((entry) => {
    const account = accountLabel(entry.account_id).toLowerCase()
    const date = formatDate(entry.date).toLowerCase()
    const note = (entry.note || '').toLowerCase()
    const amount = String(Math.abs(entry.amount))
    const category = categoryLabel(entry.category).toLowerCase()
    const type = typeLabel(entry).toLowerCase()
    return matchesTransactionSearch(keyword, [account, date, entry.date, note, amount, category, type])
  })
})

const filteredEntries = computed(() => {
  if (!validDateRange.value) return []
  return nonDateFilteredEntries.value.filter(entry =>
    (!startDate.value || entry.date >= startDate.value) && (!endDate.value || entry.date <= endDate.value))
})
const priorPeriod = computed(() => shiftDateRange(startDate.value,endDate.value,-1))
const periodRows = computed(() => {
  if (!priorPeriod.value) return []
  const {start,end} = priorPeriod.value
  const prior = calculateVisibleCashflow(nonDateFilteredEntries.value.filter(entry => entry.date >= start && entry.date <= end))
  return compareCashflow(visibleCashflow.value,prior)
})
const sortedEntries = computed(() => {
  const list = collapseTransferEntries(filteredEntries.value)
  return list.sort((a, b) => {
    const asc = sortOrder.value === 'asc'
    let comparison = 0
    if (sortKey.value === 'date') comparison = a.date.localeCompare(b.date) || a.createdAt - b.createdAt
    else if (sortKey.value === 'amount') comparison = a.amount - b.amount
    else if (sortKey.value === 'account_id') comparison = accountLabel(a.account_id).localeCompare(accountLabel(b.account_id))
    else if (sortKey.value === 'note') comparison = (a.note || '').localeCompare(b.note || '')
    else if (sortKey.value === 'sub_type') comparison = (a.sub_type || '').localeCompare(b.sub_type || '')
    else if (sortKey.value === 'category') comparison = (a.category || '').localeCompare(b.category || '')
    return asc ? comparison : -comparison
  })
})

const visibleCashflow = computed(() => calculateVisibleCashflow(filteredEntries.value))

const totalTransactionCount = computed(() => collapseTransferEntries(entries.value).length)

const quickRange = computed<'week' | 'month' | null>(() => {
  const today = new Date()
  const weekStart = startOfWeek(today)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  if (startDate.value === toISODate(weekStart) && endDate.value === toISODate(weekEnd)) return 'week'
  if (startDate.value === toISODate(monthStart) && endDate.value === toISODate(monthEnd)) return 'month'
  return null
})

type FilterChipKey = 'search' | 'type' | 'category' | 'account' | 'date' | 'amount' | 'settlement'
const activeFilterChips = computed(() => {
  const chips: { key: FilterChipKey; label: string }[] = []
  const types: Record<string, string> = { expense: '支出', income: '收入', zibao: '孜保', zi: '保代墊', transfer: '轉帳' }
  if (searchQuery.value) chips.push({ key: 'search', label: `搜尋：${searchQuery.value}` })
  if (filterType.value !== 'all') chips.push({ key: 'type', label: types[filterType.value] || filterType.value })
  if (filterCategory.value !== 'all') chips.push({ key: 'category', label: categoryLabel(filterCategory.value) })
  if (filterAccount.value !== 'all') chips.push({ key: 'account', label: '帳戶：' + (filterAccount.value === 'unassigned' ? '未指定' : accountLabel(filterAccount.value.slice(3))) })
  if (startDate.value || endDate.value) chips.push({ key: 'date', label: !validDateRange.value ? '日期範圍無效' : quickRange.value === 'week' ? '本週' : quickRange.value === 'month' ? '本月' : `${startDate.value || '不限'} ～ ${endDate.value || '不限'}` })
  if (minAmount.value || maxAmount.value) chips.push({ key: 'amount', label: amountRange.value.valid ? `金額：${minAmount.value || '不限'} ～ ${maxAmount.value || '不限'}` : '金額範圍無效' })
  if (filterSettlement.value === 'unsettled') chips.push({ key: 'settlement', label: '未結算' })
  return chips
})
const clearFilter = (key: FilterChipKey) => {
  if (key === 'search') searchQuery.value = ''
  else if (key === 'type') filterType.value = 'all'
  else if (key === 'category') filterCategory.value = 'all'
  else if (key === 'account') filterAccount.value = 'all'
  else if (key === 'date') { startDate.value = ''; endDate.value = '' }
  else if (key === 'amount') { minAmount.value = ''; maxAmount.value = '' }
  else if (key === 'settlement') filterSettlement.value = 'all'
  nextTick(() => filterToggleRef.value?.focus())
}
const clearAllChips = () => {
  resetFilters()
  nextTick(() => filterToggleRef.value?.focus())
}

const setQuickRange = (range: 'week' | 'month') => {
  if (quickRange.value === range) {
    startDate.value = ''
    endDate.value = ''
    return
  }
  const today = new Date()
  const start = range === 'week' ? startOfWeek(today) : new Date(today.getFullYear(), today.getMonth(), 1)
  const end = range === 'week' ? new Date(start) : new Date(today.getFullYear(), today.getMonth() + 1, 0)
  if (range === 'week') end.setDate(end.getDate() + 6)
  startDate.value = toISODate(start)
  endDate.value = toISODate(end)
}

const toggleTypeFilter = (type: 'zibao' | 'zi') => {
  filterType.value = filterType.value === type ? 'all' : type
}

const toggleUnsettled = () => {
  filterSettlement.value = filterSettlement.value === 'unsettled' ? 'all' : 'unsettled'
}

const getSortArrow = (key: string) => {
  if (sortKey.value !== key) return ''
  return sortOrder.value === 'desc' ? '↓' : '↑'
}

const visibleIds = computed(() => visibleSelectionIds(sortedEntries.value))
const selectedCount = computed(() => [...selectedIds.value].filter(id => visibleIds.value.has(id)).length)
const selectedCashflow = computed(() => calculateSelectedCashflow(sortedEntries.value, selectedIds.value))
const allSelected = computed(() => sortedEntries.value.length > 0 && selectedCount.value === sortedEntries.value.length)

const startEdit = (entry: ExpenseEntry) => {
  editingId.value = entry.id
}

const repeatEntry = (entry: ExpenseEntry) => {
  if (isTransferEntry(entry)) return
  router.push({ path: '/total/entry', query: { from: '/total', repeat: entry.id } })
}

const cancelEdit = () => editingId.value = null

const onEntryDeleted = (id: string) => {
  if (selectedIds.value.has(id)) {
    const next = new Set(selectedIds.value)
    next.delete(id)
    selectedIds.value = next
  }
}

const toggleSelect = (id: string) => {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

const isSelected = (id: string) => selectedIds.value.has(id)

const toggleSelectAll = () => {
  const next = new Set(selectedIds.value)
  visibleIds.value.forEach(id => allSelected.value ? next.delete(id) : next.add(id))
  selectedIds.value = next
}

watch(entries, (list) => {
  const ids = new Set(list.map(e => e.id))
  const next = new Set<string>()
  selectedIds.value.forEach(id => { if (ids.has(id)) next.add(id) })
  selectedIds.value = next
})

watch(sortedEntries, (list) => {
  const allowed = new Set(list.map(entry => entry.id))
  selectedIds.value = new Set([...selectedIds.value].filter(id => allowed.has(id)))
})

const toggleSort = (key: 'date' | 'amount' | 'account_id' | 'note' | 'sub_type' | 'category') => {
  if (sortKey.value === key) sortOrder.value = sortOrder.value === 'desc' ? 'asc' : 'desc'
  else {
    sortKey.value = key
    sortOrder.value = 'desc'
  }
}

const openBulkDelete = () => { if (selectedCount.value) bulkModalOpen.value = true }
const closeBulkDelete = () => bulkModalOpen.value = false
const { dialogRef: bulkDialogRef } = useDialogAccessibility(bulkModalOpen, closeBulkDelete)

const confirmBulkDelete = async () => {
  const targets = Array.from(selectedIds.value).filter(id => visibleIds.value.has(id))
  const result = await deleteEntries(targets)
  if (!result.ok) {
    danger(`刪除失敗：${result.error || '請稍後再試'}`)
    return
  }
  vibrate([40, 30, 40])
  success(result.syncStatus === 'pending' ? `已在本機刪除 ${targets.length} 筆，等待同步` : `成功刪除 ${targets.length} 筆紀錄`)
  selectedIds.value = new Set()
  bulkModalOpen.value = false
}

const bulkEditForm = reactive({
  account_id: '__unchanged__',
  category: '__unchanged__',
})
const bulkEditing = ref(false)
const bulkEditableEntries = computed(() => [...selectedIds.value]
  .filter(id => visibleIds.value.has(id))
  .map(id => entries.value.find(entry => entry.id === id))
  .filter((entry): entry is ExpenseEntry => Boolean(entry && !isTransferEntry(entry) && !entry.settlement_group_id)))
const bulkSkippedCount = computed(() => selectedCount.value - bulkEditableEntries.value.length)
const canSubmitBulkEdit = computed(() => bulkEditableEntries.value.length > 0 && (bulkEditForm.account_id !== '__unchanged__' || bulkEditForm.category !== '__unchanged__'))

const openBulkEdit = () => {
  if (!selectedCount.value) return
  bulkEditForm.account_id = '__unchanged__'
  bulkEditForm.category = '__unchanged__'
  bulkEditModalOpen.value = true
}

const closeBulkEdit = () => {
  if (!bulkEditing.value) bulkEditModalOpen.value = false
}
const { dialogRef: bulkEditDialogRef } = useDialogAccessibility(bulkEditModalOpen, closeBulkEdit)

const confirmBulkEdit = async () => {
  if (!canSubmitBulkEdit.value || bulkEditing.value) return
  bulkEditing.value = true
  try {
    const updates = bulkEditableEntries.value.map(entry => ({
      ...entry,
      account_id: bulkEditForm.account_id === '__unchanged__'
        ? entry.account_id
        : bulkEditForm.account_id === '__unassigned__' ? null : bulkEditForm.account_id,
      category: entry.amount < 0 || bulkEditForm.category === '__unchanged__'
        ? entry.category
        : bulkEditForm.category === '__clear__' ? null : bulkEditForm.category,
    }))
    const result = await updateEntries(updates)
    if (!result.ok) {
      danger(`批次修改失敗：${result.error || '請稍後再試'}`)
      return
    }
    success(result.syncStatus === 'pending' ? `已在本機更新 ${updates.length} 筆，等待同步` : `成功更新 ${updates.length} 筆紀錄`)
    selectedIds.value = new Set()
    bulkEditModalOpen.value = false
  } finally {
    bulkEditing.value = false
  }
}

const accountLabel = (accountId?: string | null) => {
  if (!accountId) return '未指定'
  return accounts.value.find(a => a.id === accountId)?.name || '未指定'
}

const zibaoSettleModalOpen = ref(false)
const settleStartDate = ref('')
const settleEndDate = ref('')
const settlementDate = ref(toISODate(new Date()))
const isSettling = ref(false)
const undoCandidateId = ref('')
const undoingGroupId = ref('')

const openSettleModal = () => {
  const today = new Date()
  const weekStart = startOfWeek(today)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  settleStartDate.value = toISODate(weekStart)
  settleEndDate.value = toISODate(weekEnd)
  settlementDate.value = toISODate(today)
  zibaoSettleModalOpen.value = true
}

const closeSettleModal = () => { if (!isSettling.value) zibaoSettleModalOpen.value = false }
const { dialogRef: settlementDialogRef } = useDialogAccessibility(zibaoSettleModalOpen, closeSettleModal)

const unsettledZibaoEntries = computed(() => {
  if (!settleStartDate.value || !settleEndDate.value) return []
  return entries.value.filter(e => {
    return e.date >= settleStartDate.value && 
           e.date <= settleEndDate.value && 
           e.sub_type === 'zibao' && 
           e.amount > 0 &&
           !e.settled_at &&
           !(e.note?.includes('[已結算]')) &&
           !isTransferEntry(e)
  })
})

const unsettledZiEntries = computed(() => {
  if (!settleStartDate.value || !settleEndDate.value) return []
  return entries.value.filter(e => {
    return e.date >= settleStartDate.value &&
           e.date <= settleEndDate.value &&
           e.sub_type === 'zi' &&
           e.amount > 0 &&
           !e.settled_at &&
           !(e.note?.includes('[已結算]')) &&
           !isTransferEntry(e)
  })
})

const unsettledSettlementEntries = computed(() => [...unsettledZibaoEntries.value, ...unsettledZiEntries.value])
const settleZibaoOriginal = computed(() => unsettledZibaoEntries.value.reduce((sum, e) => sum + e.amount, 0))
const settleZibaoShares = computed(() => allocateHalfShares(unsettledZibaoEntries.value))
const settleZibaoPersonal = computed(() => settleZibaoOriginal.value - [...settleZibaoShares.value.values()].reduce((sum, amount) => sum + amount, 0))
const settleZiReceivable = computed(() => unsettledZiEntries.value.reduce((sum, e) => sum + e.amount, 0))
const settleTotalReceivable = computed(() => [...settleZibaoShares.value.values()].reduce((sum, amount) => sum + amount, 0) + settleZiReceivable.value)

const settlementGroups = computed(() => {
  const groups = new Map<string, ExpenseEntry[]>()
  entries.value.forEach((entry) => {
    if (!entry.settlement_group_id || !entry.settled_at) return
    const group = groups.get(entry.settlement_group_id) ?? []
    group.push(entry)
    groups.set(entry.settlement_group_id, group)
  })
  return [...groups.entries()].flatMap(([id, groupEntries]) => {
    const originals = groupEntries.filter(entry => entry.amount > 0 && (entry.sub_type === 'zibao' || entry.sub_type === 'zi'))
    if (!originals.length) return []
    const reimbursement = groupEntries.find(entry => entry.amount < 0 && entry.sub_type === 'general')
    const settledAt = originals[0]?.settled_at ?? ''
    return [{
      id,
      amount: originals.reduce((sum, entry) => sum + (entry.settled_amount ?? 0), 0),
      count: originals.length,
      receivedDate: reimbursement?.date ?? '未知',
      settledAt,
      settledLabel: settledAt ? new Date(settledAt).toLocaleString('zh-TW') : '',
    }]
  }).sort((a, b) => b.settledAt.localeCompare(a.settledAt))
})

const confirmUndoSettlement = async (groupId: string) => {
  if (undoingGroupId.value) return
  undoingGroupId.value = groupId
  try {
    const result = await undoSettlement(groupId)
    if (!result.ok) {
      danger(`撤銷失敗：${result.error || '請稍後再試'}`)
      return
    }
    undoCandidateId.value = ''
    success(result.syncStatus === 'pending' ? '已在本機撤銷結算，等待同步' : '結算已撤銷')
  } finally {
    undoingGroupId.value = ''
  }
}

const confirmZibaoSettlement = async () => {
  const targets = [...unsettledSettlementEntries.value]
  if (targets.length === 0) return
  isSettling.value = true
  vibrate([30, 50, 30])
  try {
    const result = await settleEntries(targets, settlementDate.value)
    if (!result.ok) {
      danger(`結算失敗：${result.error || '請稍後再試'}`)
      return
    }
    zibaoSettleModalOpen.value = false
    vibrate([20, 10, 20])
    success(result.syncStatus === 'pending' ? `已在本機結算 ${targets.length} 筆，等待同步` : `成功結算 ${targets.length} 筆紀錄`)
  } catch (err) {
    danger(`結算發生錯誤：${(err as Error).message}`)
  } finally {
    isSettling.value = false
  }
}

const expandedEntries = ref(new Set<string>())
const isExpanded = (id: string) => expandedEntries.value.has(id)
const toggleExpand = (id: string) => {
  if (expandedEntries.value.has(id)) expandedEntries.value.delete(id)
  else {
    expandedEntries.value.add(id)
    vibrate(10)
  }
}

watch(editingId, (v) => { if (v) vibrate(10) })
watch(bulkModalOpen, (v) => { if (v) vibrate(10) })
watch(bulkEditModalOpen, (v) => { if (v) vibrate(10) })
watch(zibaoSettleModalOpen, (v) => { if (v) vibrate(10) })

defineExpose({ openBulkDelete, openSettleModal })
</script>

<style scoped>
.text-success { color: var(--success); }
.text-right { text-align: right; }
.text-center { text-align: center; }

.badge-income {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(103, 232, 249, 0.15);
  color: var(--success);
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  margin-left: 6px;
  vertical-align: middle;
  font-family: var(--font-pixel);
}

.type-badge {
  font-family: var(--font-pixel);
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid transparent;
  letter-spacing: 0.05em;
  display: inline-block;
  position: relative;
  overflow: hidden;
}
.type-general {
  color: var(--ink-light);
  background: rgba(255, 255, 255, 0.05);
}
.type-general::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 0%, rgba(168, 85, 247, 0.12) 50%, transparent 100%);
  background-size: 200% 100%;
  animation: none;
  pointer-events: none;
}
.type-zibao {
  color: var(--primary-light);
  background: rgba(168, 85, 247, 0.15);
  border: 1px solid rgba(168, 85, 247, 0.3);
  text-shadow: 0 0 8px rgba(168, 85, 247, 0.4);
}
.type-zibao::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 16'%3E%3Ccircle cx='8' cy='8' r='6' fill='none' stroke='%23C084FC' stroke-width='0.8' opacity='0.5'/%3E%3Ccircle cx='8' cy='8' r='3.5' fill='none' stroke='%23C084FC' stroke-width='0.6' opacity='0.7'/%3E%3Ccircle cx='8' cy='8' r='1.5' fill='%23C084FC' opacity='0.6'/%3E%3Ccircle cx='28' cy='8' r='5' fill='none' stroke='%23C084FC' stroke-width='0.7' opacity='0.4'/%3E%3Ccircle cx='28' cy='8' r='2.5' fill='none' stroke='%23C084FC' stroke-width='0.5' opacity='0.6'/%3E%3C/svg%3E");
  background-size: 40px 16px;
  background-repeat: repeat-x;
  animation: none;
  pointer-events: none;
  opacity: 0.6;
}
.type-zi {
  color: var(--danger);
  background: rgba(225, 29, 72, 0.12);
  border: 1px solid rgba(225, 29, 72, 0.25);
}
.type-zi::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 16'%3E%3Cpath d='M2,4 Q6,2 10,5 T18,4 T26,5 T34,4 T38,5' fill='none' stroke='%23EF4444' stroke-width='0.7' opacity='0.5'/%3E%3Ccircle cx='5' cy='11' r='1.2' fill='%23EF4444' opacity='0.6'/%3E%3Ccircle cx='15' cy='12' r='0.9' fill='%23EF4444' opacity='0.5'/%3E%3Ccircle cx='25' cy='11' r='1.1' fill='%23EF4444' opacity='0.55'/%3E%3Ccircle cx='35' cy='12' r='0.8' fill='%23EF4444' opacity='0.45'/%3E%3C/svg%3E");
  background-size: 40px 16px;
  background-repeat: repeat-x;
  animation: none;
  pointer-events: none;
  opacity: 0.7;
}
.type-transfer {
  color: var(--cursed-cyan);
  background: rgba(59, 130, 246, 0.15);
  border: 1px solid rgba(59, 130, 246, 0.3);
}
.type-transfer::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 16'%3E%3Cpath d='M4,8 Q12,2 20,8 T36,8' fill='none' stroke='%2322D3EE' stroke-width='0.8' opacity='0.5'/%3E%3Cpath d='M4,8 Q12,14 20,8 T36,8' fill='none' stroke='%2322D3EE' stroke-width='0.6' opacity='0.35'/%3E%3C/svg%3E");
  background-size: 40px 16px;
  background-repeat: repeat-x;
  animation: none;
  pointer-events: none;
  opacity: 0.6;
}
.list-cursed-enter-active,
.list-cursed-leave-active {
  transition: all 0.35s cubic-bezier(0.55, 0.085, 0.68, 0.53);
}
.list-cursed-enter-from {
  opacity: 0;
  transform: scale(0.95) translateY(10px);
}
.list-cursed-leave-to {
  opacity: 0;
  transform: scale(1.05);
  filter: blur(4px) drop-shadow(0 0 10px var(--primary));
}
.expense-list-transition-wrapper {
  display: contents;
}

.category-badge {
  font-family: var(--font-pixel);
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 4px;
  letter-spacing: 0.04em;
  display: inline-block;
  color: var(--ink-light);
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.compact-category {
  flex: none;
}

.custom-checkbox {
  display: block;
  position: relative;
  width: 18px;
  height: 18px;
  cursor: pointer;
  user-select: none;
}
.custom-checkbox input {
  position: absolute;
  opacity: 0;
  cursor: pointer;
  height: 0;
  width: 0;
}
.checkmark {
  position: absolute;
  top: 0;
  left: 0;
  height: 18px;
  width: 18px;
  background-color: var(--bg-paper);
  border-radius: 4px;
  border: 1px solid var(--border);
  transition: all 0.2s;
}
.custom-checkbox:hover input ~ .checkmark {
  background-color: rgba(255, 255, 255, 0.1);
}
.custom-checkbox input:checked ~ .checkmark {
  background-color: var(--primary);
  border-color: var(--primary);
}
.checkmark:after {
  content: "";
  position: absolute;
  display: none;
}
.custom-checkbox input:checked ~ .checkmark:after {
  display: block;
}
.custom-checkbox .checkmark:after {
  left: 6px;
  top: 2px;
  width: 4px;
  height: 9px;
  border: solid white;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

@media (max-width: 768px) {
  .custom-checkbox {
    padding-left: 22px;
  }
  .checkmark {
    width: 20px;
    height: 20px;
  }
  .custom-checkbox .checkmark:after {
    left: 7px;
    top: 3px;
  }
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 16px;
}
.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 8px;
}

.settle-btn {
  width: 38px;
  height: 38px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  border-radius: 0;
  margin-right: 8px;
}
.panel-title-group {
  display: flex;
  align-items: center;
  gap: 12px;
}
.panel-title-group h2 {
  font-size: 18px;
  margin: 0;
}
.pill {
  background: var(--ink);
  color: white;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 99px;
  font-family: var(--font-pixel);
}

.list-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  padding: 0 8px;
}

.toolbar-primary {
  display: flex;
  gap: 8px;
}

.search-help { margin: 0; color: var(--ink-light); font-size: 13px; line-height: 1.45; }

.quick-filters {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.quick-filters::-webkit-scrollbar {
  display: none;
}

.quick-filters button {
  min-height: 44px;
  flex: none;
  padding: 0 11px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--ink-light);
  font-family: var(--font-pixel);
  font-size: 11px;
}

.quick-filters button.active {
  border-color: var(--primary-light);
  background: rgba(147, 51, 234, 0.22);
  color: var(--ink);
}

.search-box {
  flex: 1;
  min-width: 0;
}

.filter-toggle {
  min-width: 76px;
  min-height: 44px;
  position: relative;
}

.active-filter-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--primary-light);
  box-shadow: 0 0 8px var(--primary);
  margin-left: 6px;
}

.search-box input { min-height: 44px; }

.search-box input,
.filter-select {
  width: 100%;
  height: 40px;
  border: 1px solid var(--border);
  border-radius: 0;
  background: var(--bg-paper);
  padding: 0 12px;
  font-size: 13px;
  color: var(--ink);
  min-width: 0;
}

.search-box input:focus,
.filter-select:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 2px rgba(147, 51, 234, 0.2);
}

.filter-select option {
  background-color: #1a1025;
  color: #f0e6ff;
}
.filter-select option:checked {
  background-color: #4c1d95;
  color: #ffffff;
}


.active-filter-line {
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
  gap: 6px;
  padding: 6px 0;
}
.filter-chip {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  max-width: 100%;
  padding: 0 10px;
  border: 1px solid var(--primary-light);
  background: rgba(147, 51, 234, .14);
  color: var(--ink);
  font-size: 12px;
  text-align: left;
}
.filter-chip span:first-child { min-width: 0; overflow-wrap: anywhere; }
.filter-chip.clear-all { border-color: var(--border); background: var(--surface-strong); }
.filter-chip:focus-visible, .quick-filters button:focus-visible, .filter-toggle:focus-visible {
  outline: 2px solid var(--primary-light);
  outline-offset: 2px;
}

.result-count {
  color: var(--ink-light);
  font-size: 12px;
  padding-left: 2px;
}

.filter-panel {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.03);
}

.account-filter { display: grid; grid-column: 1 / -1; gap: 4px; color: var(--ink-light); font-size: 12px; min-width: 0; }
.account-filter .filter-select { min-height: 44px; }
.filter-amounts { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px 8px; }
.filter-amounts label { display: grid; gap: 4px; min-width: 0; color: var(--ink-light); font-size: 14px; }
.filter-amounts input { box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px; }
.filter-amounts p { grid-column: 1 / -1; margin: 0; color: var(--ink-light); font-size: 12px; overflow-wrap: anywhere; }
.filter-amounts p.range-error { color: #ffc4b9; }
.filter-dates {
  display: flex;
  align-items: center;
  gap: 8px;
  grid-column: 1 / -1;
}

.filter-dates label {
  display: grid;
  flex: 1;
  gap: 4px;
  min-width: 0;
  color: var(--ink-light);
  font-size: 11px;
}

.date-input {
  flex: 1;
  height: 44px !important; min-height: 44px; width: 100%; min-width: 0; box-sizing: border-box;
  font-family: var(--font-pixel);
  font-size: 12px;
}

.date-range-tools { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
.date-range-tools p { grid-column: 1 / -1; margin: 0; color: var(--ink-light); font-size: 12px; }
.date-range-tools p.range-error { color: #ffc4b9; }
.date-range-tools button { min-height: 44px; min-width: 0; font-size: 13px; padding: 4px; }
.date-sep {
  color: var(--ink-light);
  font-family: var(--font-pixel);
}

.reset-btn {
  min-height: 38px;
  width: max-content;
  padding: 0 12px;
  border-radius: 0;
  flex: none;
  background: var(--bg-paper);
  border: 1px solid var(--border);
  color: var(--ink-light);
}

.account-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--warning);
  color: var(--ink-light);
  font-size: 13px;
}

.settlement-date-field {
  display: grid;
  gap: 6px;
  margin-bottom: 16px;
  color: var(--ink-light);
  font-size: 13px;
}

.settlement-description {
  margin: 0 0 16px;
  color: var(--ink-light);
  font-size: 13px;
}

.settlement-period {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: end;
  gap: 8px;
  margin-bottom: 16px;
}

.settlement-period label {
  display: grid;
  gap: 5px;
  min-width: 0;
  color: var(--ink-light);
  font-size: 11px;
}

.settlement-preview {
  display: grid;
  gap: 8px;
  padding: 12px;
  margin-bottom: 16px;
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.04);
}

.settlement-preview > div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--ink-light);
  font-size: 13px;
}

.settlement-preview strong {
  color: var(--ink);
  font-family: var(--font-pixel);
}

.settlement-preview .settlement-total {
  padding-top: 9px;
  border-top: 1px solid var(--border);
  color: var(--ink);
  font-weight: 700;
}

.settlement-total strong {
  color: var(--primary-light);
  font-size: 18px;
}

.settlement-empty {
  margin: 0;
  color: var(--ink-light);
  text-align: center;
  font-size: 13px;
}

.settled-badge {
  flex: none;
  padding: 2px 5px;
  border: 1px solid rgba(34, 211, 238, 0.45);
  color: var(--cursed-cyan);
  font-family: var(--font-pixel);
  font-size: 9px;
}

.bulk-edit-field {
  display: grid;
  gap: 6px;
  margin-bottom: 14px;
  color: var(--ink-light);
  font-size: 12px;
}

.bulk-edit-note {
  color: var(--warning);
  font-size: 12px;
}

.settlement-history {
  display: grid;
  gap: 8px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.settlement-history h4 {
  margin: 0 0 4px;
  font-family: var(--font-pixel);
  font-size: 14px;
}

.settlement-history-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
}

.settlement-history-card > div:first-child {
  display: grid;
  gap: 2px;
}

.settlement-history-card strong {
  color: var(--primary-light);
  font-family: var(--font-pixel);
}

.settlement-history-card span,
.settlement-history-card small {
  color: var(--ink-light);
  font-size: 11px;
}

.undo-confirm {
  display: flex;
  gap: 6px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.reset-btn:hover {
  background: rgba(220, 38, 38, 0.1);
  color: var(--danger);
  border-color: rgba(220, 38, 38, 0.3);
}

.auth-gate {
  text-align: center;
  padding: 40px;
  background: var(--bg-paper);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  color: var(--ink-light);
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: var(--ink-light);
  font-style: italic;
  font-family: var(--font-pixel);
  opacity: 0.6;
}

.expense-list-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.expense-list-header {
  display: none;
}

.entry-card {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) minmax(min-content, auto) 76px;
  align-items: center;
  gap: 8px;
  padding: 14px 12px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%);
  transition: border-color 0.25s var(--ease-snappy), filter 0.25s var(--ease-snappy);
}

.entry-card:active {
  border-color: var(--cursed-cyan);
  filter: drop-shadow(0 0 8px rgba(0, 240, 255, 0.5));
}

.cell { min-width: 0; }
.checkbox-cell { align-self: center; }
.amount-cell { justify-self: end; white-space: nowrap; }
.actions-cell { 
  justify-self: end; 
  display: flex;
  align-items: center;
  gap: 4px;
}

.compact-main {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.compact-date {
  font-family: var(--font-pixel);
  font-size: 10px;
  color: var(--ink-light);
  flex: none;
}

.compact-type {
  font-size: 10px;
  padding: 3px 6px;
  flex: none;
}

.compact-account {
  font-size: 10px;
  color: var(--ink-light);
  background: rgba(255, 255, 255, 0.05);
  border-radius: 4px;
  padding: 3px 6px;
  max-width: 80px;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: none;
}

.compact-note {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  transition: all 0.2s ease;
  cursor: pointer;
}

.compact-note.is-expanded {
  white-space: normal;
  overflow: visible;
  word-break: break-all;
}

.compact-main .type-badge {
  letter-spacing: 0.04em;
}

.checkbox-cell {
  display: flex;
  align-items: center;
  justify-content: center;
}

.date-cell,
.type-cell,
.category-cell,
.account-cell,
.note-cell {
  display: none;
}

.compact-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
}

.amount-cell .entry-amount {
  font-family: var(--font-pixel);
  font-weight: 600;
  font-size: 15px;
}

@media (max-width: 480px) {
  .list-toolbar {
    padding: 0;
    margin-bottom: 8px;
  }

  .search-box input,
  .filter-select {
    height: 38px;
    font-size: 12px;
    padding: 0 10px;
  }

  .filter-panel {
    grid-template-columns: 1fr;
  }

  .filter-dates {
    grid-column: 1;
    flex-direction: column;
    align-items: stretch;
  }
  .date-sep { display: none; }

  .account-notice {
    align-items: flex-start;
    flex-direction: column;
  }

  .result-count {
    font-size: 11px;
  }

  .entry-card {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr) auto 76px;
    padding: 10px 12px;
    gap: 8px;
    align-items: center;
    border-bottom: 1px solid var(--border);
    width: 100%;
    overflow: hidden;
  }

  .icon-btn {
    width: 40px;
    height: 40px;
  }

  .compact-main {
    gap: 6px;
  }

  .compact-account {
    display: none;
  }
}

@media (min-width: 768px) {
  .list-toolbar {
    padding: 0;
  }

  .result-count {
    text-align: right;
    padding-left: 0;
    font-size: 11px;
  }

  .expense-list-container {
    gap: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-strong);
    box-shadow: var(--shadow-sm);
    overflow-x: auto;
    width: 100%;
  }

  .expense-list-header, 
  .entry-card {
    display: grid;
    grid-template-columns: 38px minmax(64px, 0.9fr) minmax(68px, 0.9fr) minmax(48px, 0.6fr) minmax(48px, 0.6fr) minmax(60px, 0.9fr) minmax(96px, 1.8fr) 76px;
    align-items: center;
    padding: 0 12px;
    gap: 6px;
    min-width: 540px;
  }

  .cell {
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
  }

  .note-cell {
    padding-right: 12px;
    color: var(--ink-light);
  }

  .compact-main {
    display: none;
  }

  .date-cell,
  .type-cell,
  .category-cell,
  .account-cell,
  .note-cell {
    display: block;
  }

  .expense-list-header {
    height: 48px;
    background: rgba(255, 255, 255, 0.03);
    border-bottom: 1px solid var(--border);
    font-size: 11px;
    font-weight: 600;
    color: var(--ink-light);
    font-family: var(--font-sans);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  
  .sort-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    padding: 0;
    font-weight: inherit;
  }
  
  .sort-btn.right { margin-left: auto; }
  .sort-btn:hover { color: var(--ink); }

  .entry-card {
    height: 52px;
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
    clip-path: none;
    margin: 0;
    background: var(--surface-strong);
    transition: background 0.1s;
    font-size: 14px;
    color: var(--ink);
  }
  
  .entry-card:last-child {
    border-bottom: none;
  }

  .entry-card:hover {
    background: rgba(255, 255, 255, 0.05);
  }
  
  .entry-card.selected {
    background: rgba(88, 28, 135, 0.2);
    border-left: 3px solid var(--primary);
  }

  .entry-amount {
    font-family: var(--font-pixel); 
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  
  .entry-date {
    color: var(--ink-light);
    font-family: var(--font-pixel);
    font-size: 13px;
  }
  
  .entry-note {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-right: 16px;
    color: var(--ink-light);
  }
}

.modal-overlay {
  display: none;
}

.modal-header h3 {
  font-size: 18px;
  text-align: center;
}

.modal-content {
  margin-bottom: 20px;
}

.modal-actions {
  display: flex;
  gap: 12px;
}
.modal-actions button { flex: 1; }



.icon-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  width: 36px;
  height: 36px;
  padding: 0;
  border-radius: 0;
  color: var(--ink-light);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}
.icon-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--ink);
}
.icon-btn svg { width: 18px; height: 18px; }
.icon-btn.danger:hover { color: var(--danger); background: rgba(229, 62, 62, 0.15); }

@media (max-width: 768px) {
  .icon-btn {
    width: 38px;
    height: 38px;
  }
  .icon-btn svg {
    width: 20px;
    height: 20px;
  }
}

.selection-bar {
  position: fixed;
  bottom: calc(var(--mobile-nav-height) + 20px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--ink);
  color: white;
  padding: 12px 20px;
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%);
  display: flex;
  align-items: center;
  gap: 24px;
  box-shadow: 0 10px 30px rgba(0,0,0,0.3);
  z-index: 1000;
  width: auto;
  min-width: 280px;
  justify-content: space-between;
}

.selection-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.selection-count {
  background: var(--primary);
  color: white;
  min-width: 24px;
  height: 24px;
  border-radius: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  font-family: var(--font-pixel);
}

.selection-text {
  font-size: 14px;
  font-weight: 600;
}

.selection-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.selection-btn {
  border: none;
  background: transparent;
  color: white;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  white-space: nowrap;
  padding: 6px 12px;
  border-radius: 0;
  transition: background-color 0.2s, border-color 0.2s;
}

.selection-btn.cancel {
  opacity: 0.7;
}

.selection-btn.cancel:hover {
  opacity: 1;
  background: rgba(255,255,255,0.1);
}

.selection-btn.delete {
  background: #792F3B;
  border: 1px solid #FF8585;
}

.selection-btn.edit {
  border: 1px solid var(--primary-light);
  color: var(--primary-light);
}

.selection-btn.edit:hover {
  background: rgba(147, 51, 234, 0.18);
}

.selection-btn.delete:hover {
  background: #9C3947;
}

.selection-btn :deep(svg) {
  width: 16px;
  height: 16px;
  flex: none;
}

.selection-bar-enter-active,
.selection-bar-leave-active {
  transition: all 0.4s cubic-bezier(0.18, 0.89, 0.32, 1.28);
}

.selection-bar-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(40px) scale(0.9);
}

.selection-bar-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(20px) scale(0.95);
}

@media (max-width: 768px) {
  .selection-bar {
    bottom: calc(var(--mobile-nav-height) + 16px);
    width: calc(100% - 24px);
    min-width: 0;
    border-radius: 0;
  }
}

@media (max-width: 480px) {
  .selection-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    padding: 10px 12px;
  }
  .selection-info { justify-content: center; }
  .selection-text { white-space: nowrap; }
  .selection-actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .selection-btn { padding: 6px; }
}

@media (min-width: 769px) {
  .selection-bar {
    bottom: 32px;
  }
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.selection-bar.glass {
  background: #171223;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  border: 1px solid var(--glass-border);
  color: var(--ink);
}

.selection-bar.glass .selection-text {
  color: var(--ink);
}

.selection-bar.glass .selection-btn.cancel {
  color: var(--ink-light);
}

.cursed-spirit-silhouette {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  animation: fadeIn 0.4s ease both;
}

.cursed-spirit-silhouette.size-special .spirit-svg {
  filter: drop-shadow(0 0 12px rgba(239, 68, 68, 0.5));
}

.spirit-svg {
  width: 100px;
  height: 80px;
  filter: drop-shadow(0 0 8px rgba(147, 51, 234, 0.5));
  animation: none;
}

.spirit-eye {
  animation: none;
}

.spirit-label {
  font-family: var(--font-pixel);
  font-size: 10px;
  color: var(--primary-light);
  letter-spacing: 0.1em;
  text-shadow: var(--text-glow);
  opacity: 0.7;
}

.exorcism-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100px;
  position: relative;
  margin-bottom: 8px;
}

.black-flash-burst {
  position: absolute;
  width: 120px;
  height: 120px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(147,51,234,0.6) 30%, transparent 70%);
  display: none;
  pointer-events: none;
}

.spirit-shattering {
  width: 100px;
  height: 80px;
  animation: spiritShatter 0.6s cubic-bezier(0, 1, 0, 1) forwards;
  filter: drop-shadow(0 0 10px rgba(147, 51, 234, 0.8));
}

@keyframes spiritShatter {
  0% { transform: scale(1) rotate(0); opacity: 1; }
  50% { transform: scale(1.3) rotate(10deg); opacity: 0.7; filter: none; }
  100% { transform: scale(2.5) rotate(25deg); opacity: 0; filter: blur(8px); }
}

.exorcism-text {
  font-family: var(--font-pixel);
  font-size: 24px;
  font-weight: 900;
  color: var(--ink);
  text-shadow: 0 0 16px rgba(147, 51, 234, 0.9), 0 0 32px rgba(239, 68, 68, 0.6);
  letter-spacing: 0.15em;
  animation: exorcismTextImpact 0.5s cubic-bezier(0, 1, 0, 1) both;
  position: absolute;
  z-index: 2;
}

@keyframes exorcismTextImpact {
  0% { transform: scale(2) skewX(-15deg); opacity: 0; }
  30% { transform: scale(1.2) skewX(5deg); opacity: 1; }
  100% { transform: scale(1) skewX(0); opacity: 1; }
}
.visible-cashflow { display:grid; gap:8px; border:1px solid var(--border); border-radius:12px; padding:12px; background:var(--card-bg,transparent); min-width:0; }
.cashflow-heading { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 10px; }
.cashflow-heading strong { font-size:14px; }
.cashflow-heading span,.cashflow-figures span { font-size:12px; color:var(--text-muted,#a9a9b2); }
.cashflow-figures { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }
.cashflow-figures>div { min-width:0; display:grid; gap:4px; }
.cashflow-figures strong { font-variant-numeric:tabular-nums; font-size:clamp(14px,4vw,20px); overflow-wrap:anywhere; }
.result-selection { display:flex; flex-wrap:wrap; align-items:center; gap:8px; min-width:0; }
.visible-selection { min-height:44px; padding:8px 14px; font-size:.83rem; white-space:normal; }
.visible-selection[aria-pressed="true"] { border-color:var(--accent); }
.result-sort-line { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; }
.sort-field { display:flex; align-items:center; gap:7px; font-size:.82rem; }
.sort-field select { min-height:44px; min-width:0; max-width:100%; color:var(--text); background:var(--surface, #1a1a22); border:1px solid var(--border); border-radius:8px; padding:4px 8px; font:inherit; }
.sort-field select:focus-visible { outline:2px solid #a5b4fc; outline-offset:2px; }
@media(max-width:390px){.result-sort-line{align-items:stretch; flex-direction:column}.sort-field select{flex:1}}
/* Separate selected subtotal from visible-filter totals and account balance. */
.selected-cashflow { display:grid; gap:10px; min-width:0; padding:12px; border-left:3px solid var(--accent); border-radius:8px; background:var(--surface,#1a1a22); }
.selected-cashflow-heading { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 8px; }
.selected-cashflow-heading strong { font-size:14px; }
.selected-cashflow-heading span,.selected-cashflow-figures span { font-size:12px; color:var(--text-muted,#a9a9b2); }
.selected-cashflow-figures { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
.selected-cashflow-figures > div { display:grid; min-width:0; gap:4px; }
.selected-cashflow-figures strong { font-variant-numeric:tabular-nums; font-size:clamp(14px,4vw,19px); overflow-wrap:anywhere; }
.period-compare { border: 1px solid var(--border); border-radius: 12px; padding: 0 12px 8px; background: var(--panel, #222); }
.period-compare summary { min-height:44px; cursor:pointer; line-height:1.45; padding: 10px 0; font-weight:650; color:var(--text); }
.period-compare summary span { display:block; font-size:12px; font-weight:400; color:var(--text-muted); }
.period-compare p { font-size:12px; color:var(--text-muted); margin:0 0 8px; }
.delta-viz { margin-top:14px; padding:12px 0 4px; border-top:1px solid var(--border); }
.delta-viz-axis { display:flex; justify-content:space-between; font-size:12px; color:var(--text-muted); padding:0 0 8px; }
.delta-viz-row { display:grid; grid-template-columns:minmax(44px,.8fr) minmax(64px,1.5fr) minmax(66px,1fr); gap:8px; align-items:center; margin-bottom:10px; font-size:12px; }
.delta-viz-row strong { text-align:right; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
.delta-track { position:relative; height:20px; background:rgba(255,255,255,.04); }
.delta-axis { position:absolute; top:0; bottom:0; left:50%; border-left:1px solid var(--text-muted); }
.delta-bar { position:absolute; top:4px; height:12px; border-radius:2px; }
.delta-bar.negative { right:50%; background:#b8a4e9; }
.delta-bar.positive { left:50%; background:#9bc8f0; }
.period-compare-grid { font-variant-numeric:tabular-nums; }
.period-compare-grid > div { display:grid; grid-template-columns: .9fr 1fr 1fr 1fr; gap:6px; padding:8px 0; border-top:1px solid var(--border); align-items:center; font-size:clamp(11px,3.5vw,14px); }
.period-compare-grid > div > * { min-width:0; overflow-wrap:anywhere; }
.period-compare-grid > div > :not(:first-child) { text-align:right; }
</style>
