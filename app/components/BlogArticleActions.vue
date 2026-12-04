<script setup lang="ts">
const props = defineProps<{
  body: HTMLElement | null
  title: string
  path: string
  readingMinutes: number
}>()

const routeUrl = useRequestURL()
const { copy } = useClipboard()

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
    <span class="inline-flex items-center gap-1.5 text-xs text-muted">
      <UIcon name="i-lucide-clock-3" class="size-4" aria-hidden="true" />
      {{ readingMinutes }} Min. Lesezeit
    </span>
    <UButton
      type="button"
      size="sm"
      class="max-sm:min-h-11"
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
      class="max-sm:min-h-11"
      color="neutral"
      variant="ghost"
      icon="i-lucide-share-2"
      @click="shareArticle"
    >
      Teilen
    </UButton>
  </div>
</template>
