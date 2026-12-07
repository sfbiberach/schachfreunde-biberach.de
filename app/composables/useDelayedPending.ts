import type { MaybeRefOrGetter } from 'vue'
import { ref, toValue, watch } from 'vue'

export function useDelayedPending(pending: MaybeRefOrGetter<boolean>) {
  const visible = ref(false)

  if (!import.meta.server) {
    watch(() => toValue(pending), (isPending, _, onCleanup) => {
      visible.value = false
      if (isPending) {
        const timer = setTimeout(() => {
          visible.value = true
        }, 175)
        onCleanup(() => clearTimeout(timer))
      }
    }, { immediate: true, flush: 'sync' })
  }

  return visible
}
