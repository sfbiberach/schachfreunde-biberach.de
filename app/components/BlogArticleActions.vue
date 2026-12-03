<script setup lang="ts">
const props = defineProps<{
  body: HTMLElement | null
  title: string
  path: string
}>()

const routeUrl = useRequestURL()
const { copy } = useClipboard()
const remaining = ref<number>()
let observer: ResizeObserver | undefined
let frame = 0
let wordCount = 0

function scheduleReadingProgress() {
  if (frame) {
    return
  }

  frame = window.requestAnimationFrame(() => {
    frame = 0
    const body = props.body
    if (!body) {
      return
    }

    if (!wordCount) {
      remaining.value = undefined
      return
    }

    const rectangle = body.getBoundingClientRect()
    const readingLine = Math.min(window.innerHeight * 0.6, 480)
    const progress = rectangle.top >= 120
      ? 0
      : Math.max(0, Math.min(1, (readingLine - rectangle.top) / Math.max(1, rectangle.height)))
    remaining.value = Math.max(0, Math.ceil(wordCount * (1 - progress) / 220))
  })
}

function refreshReadingProgress() {
  const text = props.body?.innerText.trim()
  wordCount = text ? text.split(/\s+/).length : 0
  scheduleReadingProgress()
}

onMounted(() => {
  observer = new ResizeObserver(refreshReadingProgress)
  watch(() => props.body, (body, previous) => {
    if (previous) {
      observer?.unobserve(previous)
    }
    if (body) {
      observer?.observe(body)
    }
    refreshReadingProgress()
  }, { immediate: true })
  window.addEventListener('scroll', scheduleReadingProgress, { passive: true })
  window.addEventListener('resize', scheduleReadingProgress)
})

onUnmounted(() => {
  observer?.disconnect()
  if (import.meta.client) {
    window.removeEventListener('scroll', scheduleReadingProgress)
    window.removeEventListener('resize', scheduleReadingProgress)
    if (frame) {
      window.cancelAnimationFrame(frame)
    }
  }
})

const remainingLabel = computed(() => {
  if (remaining.value == null) {
    return 'Lesezeit'
  }
  if (remaining.value === 0) {
    return 'Artikelende'
  }
  return `Noch ${remaining.value} Min.`
})

function articleUrl() {
  return new URL(props.path, routeUrl.origin).href
}

async function copyArticle() {
  const articleText = props.body?.innerText.trim()
  if (!articleText) {
    return
  }

  await copy([props.title, articleText, articleUrl()].filter(Boolean).join('\n\n'), {
    title: 'Artikeltext kopiert',
    icon: 'i-lucide-check',
    error: { title: 'Artikeltext konnte nicht kopiert werden', color: 'error' },
  })
}

async function shareArticle() {
  const url = articleUrl()

  if (navigator.share) {
    try {
      await navigator.share({ title: props.title, url })
      return
    }
    catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }
    }
  }

  await copy(url, {
    title: 'Link kopiert',
    icon: 'i-lucide-check',
    error: { title: 'Link konnte nicht kopiert werden', color: 'error' },
  })
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <span class="inline-flex min-w-25 items-center gap-1.5 text-xs text-muted">
      <UIcon name="i-lucide-clock-3" class="size-4" />
      {{ remainingLabel }}
    </span>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="ghost"
      icon="i-lucide-copy"
      :disabled="!body"
      @click="copyArticle"
    >
      Text kopieren
    </UButton>
    <UButton
      type="button"
      size="sm"
      color="neutral"
      variant="ghost"
      icon="i-lucide-share-2"
      @click="shareArticle"
    >
      Teilen
    </UButton>
  </div>
</template>
