<script setup lang="ts">
const props = defineProps<{
  body: HTMLElement | null
  title: string
  path: string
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
      Seite kopieren
    </UButton>
    <UTooltip text="Seite teilen">
      <UButton
        type="button"
        size="sm"
        square
        class="max-sm:size-11"
        color="neutral"
        variant="ghost"
        icon="i-lucide-share-2"
        aria-label="Seite teilen"
        @click="shareArticle"
      />
    </UTooltip>
  </div>
</template>
