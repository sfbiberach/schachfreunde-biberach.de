<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useTimeoutFn } from '@vueuse/core'

const props = defineProps<{
  body: HTMLElement | null
  title: string
  description?: string
  url: string
  markdown?: string
  article?: boolean
  compact?: boolean
}>()

const toast = useToast()
const pageCopied = ref(false)
const { start: resetCopied } = useTimeoutFn(() => {
  pageCopied.value = false
}, 1500, { immediate: false })
async function copy(value: string, title: string) {
  const id = 'article-clipboard'
  try {
    await navigator.clipboard.writeText(value)
    toast.add({ id, title, description: undefined, color: 'success', icon: 'i-lucide-check' })
    return true
  }
  catch {
    toast.add({ id, title: 'Kopieren nicht möglich', description: 'Bitte prüfe die Zwischenablage-Berechtigung deines Browsers.', color: 'error', icon: 'i-lucide-circle-alert' })
    return false
  }
}

function plainText() {
  const body = props.body?.innerText.trim()
  // Team profiles can consist entirely of their published title and introduction.
  return body || props.description?.trim() || ''
}

async function copyPage() {
  const text = plainText()
  if (text) {
    pageCopied.value = await copy([props.title, text, props.url].join('\n\n'), 'Seite kopiert')
    resetCopied()
  }
}

const copyLink = () => copy(props.url, 'Link in die Zwischenablage kopiert')
const textFormat = computed(() => ({
  label: props.article ? 'Artikeltext kopieren' : 'Seitentext kopieren',
  icon: 'i-lucide-text',
  onSelect: () => copy(plainText(), props.article ? 'Artikeltext kopiert' : 'Seitentext kopiert'),
}))
const markdownFormats = computed(() => props.markdown
  ? [{ label: 'Markdown kopieren', icon: 'i-lucide-file-code', onSelect: () => copy(props.markdown!, 'Markdown kopiert') }]
  : [])
const formats = computed(() => [textFormat.value, ...markdownFormats.value])
const actions = computed(() => {
  const content: DropdownMenuItem[] = [...markdownFormats.value]
  if (plainText()) {
    content.unshift(
      { label: 'Titel, Text und Link kopieren', icon: 'i-lucide-clipboard', onSelect: copyPage },
      textFormat.value,
    )
  }
  const link = [{ label: 'Link kopieren', icon: 'i-lucide-link', onSelect: copyLink }]
  return content.length ? [link, content] : [link]
})
</script>

<template>
  <div class="flex items-center gap-1.5">
    <UDropdownMenu v-if="compact" :items="actions" :content="{ align: 'end' }">
      <UButton aria-label="Kopieraktionen" icon="i-lucide-ellipsis" color="neutral" variant="soft" size="sm" square />
    </UDropdownMenu>
    <template v-else>
      <UFieldGroup>
        <UButton
          label="Seite kopieren" :icon="pageCopied ? 'i-lucide-clipboard-check' : 'i-lucide-clipboard'" color="neutral" variant="soft" size="sm"
          :ui="{ leadingIcon: 'size-3.5' }" :disabled="!(body || description)" @click="copyPage"
        />
        <UDropdownMenu :items="formats" :content="{ align: 'end' }">
          <UButton
            aria-label="Kopierformat auswählen" icon="i-lucide-chevron-down" color="neutral" variant="soft"
            size="sm" square :ui="{ leadingIcon: 'size-3.5' }" class="border-l border-muted justify-center" :disabled="!(body || description)"
          />
        </UDropdownMenu>
      </UFieldGroup>
      <UTooltip text="Link kopieren">
        <UButton
          aria-label="Link kopieren" icon="i-lucide-link" color="neutral" variant="soft" size="sm" square
          :ui="{ leadingIcon: 'size-3.5' }" class="justify-center" @click="copyLink"
        />
      </UTooltip>
    </template>
  </div>
</template>
