<script setup lang="ts">
import { useEventListener, usePreferredReducedMotion } from '@vueuse/core'
import { getArticleReadingProgress } from '~/utils/articleReadingTime'

const props = defineProps<{
  target: HTMLElement | null
  readingMinutes: number
  standalone?: boolean
}>()

const progress = ref(0)
const canReturnToTop = ref(false)
const minutesLeft = computed(() => Math.ceil(props.readingMinutes * (1 - progress.value)))
const reducedMotion = usePreferredReducedMotion()
let frame = 0

function scheduleUpdate() {
  if (!import.meta.client || frame) {
    return
  }

  frame = window.requestAnimationFrame(() => {
    frame = 0
    canReturnToTop.value = window.scrollY >= window.innerHeight / 2
    const target = props.target
    if (target) {
      progress.value = getArticleReadingProgress(target.getBoundingClientRect(), window.innerHeight)
    }
  })
}

function backToTop() {
  document.getElementById('blog-article-header')?.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior: reducedMotion.value === 'reduce' ? 'instant' : 'smooth' })
}

useEventListener('scroll', scheduleUpdate, { passive: true })
useEventListener('resize', scheduleUpdate, { passive: true })
watch(() => props.target, scheduleUpdate, { flush: 'post' })
onMounted(scheduleUpdate)
onBeforeUnmount(() => {
  if (frame) {
    window.cancelAnimationFrame(frame)
  }
})
</script>

<template>
  <div
    v-show="!standalone || canReturnToTop"
    :class="standalone ? 'fixed end-4 bottom-4 z-20' : 'border-t border-default pt-2'"
  >
    <UButton
      color="neutral"
      :variant="standalone ? 'outline' : 'ghost'"
      trailing-icon="i-lucide-arrow-up"
      class="w-full justify-between text-muted"
      :label="standalone ? 'Nach oben' : undefined"
      @click="backToTop"
    >
      <template v-if="!standalone" #leading>
        <svg viewBox="0 0 16 16" aria-hidden="true" class="size-4 shrink-0 -rotate-90" fill="none" stroke-width="2">
          <circle cx="8" cy="8" r="6.5" class="stroke-(--ui-border-accented)" />
          <circle
            cx="8"
            cy="8"
            r="6.5"
            stroke-linecap="round"
            pathLength="100"
            stroke-dasharray="100"
            :stroke-dashoffset="100 - progress * 100"
            class="stroke-primary"
          />
        </svg>
      </template>
      <template v-if="!standalone" #default>
        <span class="flex-1 text-start tabular-nums">
          {{ minutesLeft ? `Noch ${minutesLeft} Min.` : 'Artikelende' }}<span class="sr-only">, zurück nach oben</span>
        </span>
      </template>
    </UButton>
  </div>
</template>
