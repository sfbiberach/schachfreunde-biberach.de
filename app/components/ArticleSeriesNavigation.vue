<script setup lang="ts">
interface SeriesLink {
  path: string
  title: string
}

const props = defineProps<{
  previous: SeriesLink | null
  next: SeriesLink | null
  season: number
}>()

const links = computed(() => [
  { item: props.previous, label: 'Vorheriger Bericht', icon: 'i-lucide-arrow-left', rel: 'prev' },
  { item: props.next, label: 'Nächster Bericht', icon: 'i-lucide-arrow-right', rel: 'next' },
].flatMap(link => link.item ? [{ ...link, item: link.item }] : []))
</script>

<template>
  <nav v-if="previous || next" aria-label="Teil dieser Serie" class="not-prose mt-8 border-t border-default pt-5">
    <p class="mb-3 text-sm font-semibold text-highlighted">
      Teil dieser Serie <span class="font-normal text-muted">· {{ season }}</span>
    </p>
    <ul class="grid gap-2 sm:grid-cols-2">
      <li v-for="link in links" :key="link.rel">
        <NuxtLink
          :to="link.item.path"
          :rel="link.rel"
          class="flex h-full min-w-0 items-center gap-2 rounded-md border border-default px-3 py-2.5 hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <UIcon :name="link.icon" class="size-4 shrink-0 text-muted" aria-hidden="true" />
          <span class="min-w-0">
            <span class="block text-xs text-muted">{{ link.label }}</span>
            <span class="block text-sm font-medium wrap-break-word text-highlighted">{{ link.item.title }}</span>
          </span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
