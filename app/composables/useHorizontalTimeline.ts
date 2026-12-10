import type { Ref, WatchSource } from 'vue'
import { usePreferredReducedMotion, useResizeObserver } from '@vueuse/core'

const edgeTolerance = 2

export function useHorizontalTimeline(track: Readonly<Ref<HTMLOListElement | null>>, items: WatchSource<unknown>) {
  const reducedMotion = usePreferredReducedMotion()
  const directions = ref({ previous: false, next: false })
  const trackClass = 'flex snap-x snap-mandatory overflow-x-auto overscroll-x-none [scrollbar-width:none]'

  function updateDirections() {
    const list = track.value
    if (list) {
      directions.value = {
        previous: list.scrollLeft > edgeTolerance,
        next: list.scrollLeft + list.clientWidth < list.scrollWidth - edgeTolerance,
      }
    }
  }

  function scroll(direction: -1 | 1) {
    const list = track.value
    if (!list) {
      return
    }

    const max = Math.max(0, list.scrollWidth - list.clientWidth)
    const current = Math.max(0, Math.min(max, list.scrollLeft))
    if (direction === -1 ? current <= edgeTolerance : max - current <= edgeTolerance) {
      return
    }

    list.scrollTo({
      left: Math.max(0, Math.min(max, current + list.clientWidth * direction)),
      behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth',
    })
  }

  function revealLink(event: FocusEvent) {
    const link = event.currentTarget
    if (link instanceof HTMLElement && link.matches(':focus-visible')) {
      link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
  }

  onMounted(updateDirections)
  useResizeObserver(track, updateDirections)
  watch(items, updateDirections, { flush: 'post' })

  return { trackClass, directions, updateDirections, scroll, revealLink }
}
