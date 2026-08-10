import type { Ref } from 'vue'

export const useDialogAccessibility = (open: Ref<boolean>, close: () => void) => {
  const dialogRef = ref<HTMLElement | null>(null)
  let previousFocus: HTMLElement | null = null

  const focusableElements = () => {
    if (!dialogRef.value) return []
    return Array.from(dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ))
  }

  const handleKeydown = (event: KeyboardEvent) => {
    if (!open.value) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const focusable = focusableElements()
    if (!focusable.length) {
      event.preventDefault()
      dialogRef.value?.focus()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  watch(open, async (visible) => {
    if (!import.meta.client) return
    if (visible) {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      const firstFocusable = focusableElements()[0]
      if (firstFocusable) firstFocusable.focus()
      else dialogRef.value?.focus()
    } else {
      previousFocus?.focus()
      previousFocus = null
    }
  }, { immediate: true })

  onMounted(() => window.addEventListener('keydown', handleKeydown))
  onUnmounted(() => window.removeEventListener('keydown', handleKeydown))

  return { dialogRef }
}
