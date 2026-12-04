<script setup lang="ts">
const props = defineProps<{
  body: HTMLElement | null
  title: string
  url: string
  markdown?: string
}>()

const toast = useToast()
async function copy(value: string, title: string) {
  const id = 'article-clipboard'
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ id, title, description: undefined, color: 'success', icon: 'i-lucide-check' })
  }
  catch {
    toast.add({ id, title: 'Kopieren nicht möglich', description: 'Bitte prüfe die Zwischenablage-Berechtigung deines Browsers.', color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

function copyPage() {
  const text = props.body?.innerText.trim()
  if (text) {
    return copy([props.title, text, props.url].join('\n\n'), 'Seite kopiert')
  }
}

const formats = computed(() => [
  { label: 'Artikeltext kopieren', icon: 'i-lucide-text', onSelect: () => copy(props.body?.innerText.trim() || '', 'Artikeltext kopiert') },
  ...(props.markdown ? [{ label: 'Markdown kopieren', icon: 'i-lucide-file-code', onSelect: () => copy(props.markdown!, 'Markdown kopiert') }] : []),
])
</script>

<template>
  <div class="flex items-center gap-2">
    <UFieldGroup>
      <UButton
        label="Seite kopieren" icon="i-lucide-copy" color="neutral" variant="subtle" size="sm"
        class="max-sm:min-h-11" :disabled="!body" @click="copyPage"
      />
      <UDropdownMenu :items="formats" :content="{ align: 'end' }">
        <UButton
          aria-label="Kopierformat auswählen" icon="i-lucide-chevron-down" color="neutral" variant="subtle"
          size="sm" square class="max-sm:size-11" :disabled="!body"
        />
      </UDropdownMenu>
    </UFieldGroup>
    <UTooltip text="Link kopieren">
      <UButton
        aria-label="Link kopieren" icon="i-lucide-link" color="neutral" variant="ghost" size="sm" square
        class="max-sm:size-11" @click="copy(url, 'Link in die Zwischenablage kopiert')"
      />
    </UTooltip>
  </div>
</template>
