import type { MaybeRefOrGetter } from 'vue'
import { ref, toValue, watch } from 'vue'

export function useDelayedPending(pending: MaybeRefOrGetter<boolean>, delay = 175) {
  const visible = ref(false)

  if (!import.meta.server) {
    watch(() => toValue(pending), (isPending, _, onCleanup) => {
      visible.value = false
      if (isPending) {
        const timer = setTimeout(() => {
          visible.value = true
        }, delay)
        onCleanup(() => clearTimeout(timer))
      }
    }, { immediate: true, flush: 'sync' })
  }

  return visible
}
