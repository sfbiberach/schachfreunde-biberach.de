<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  title: string
  to: RouteLocationRaw
  articles: ({ path: string, title: string, description?: string } | null)[]
}>()
</script>

<template>
  <section v-if="articles.some(Boolean)" aria-labelledby="related-heading" class="flex flex-col gap-6 border-t border-default pt-12 pb-24">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="related-heading" class="text-2xl font-semibold text-highlighted">
        {{ title }}
      </h2>
      <ULink :to="to" class="text-sm text-muted hover:underline">
        Alle anzeigen
      </ULink>
    </div>
    <UContentSurround
      :surround="articles"
      :ui="{ linkTitle: 'whitespace-normal overflow-visible', linkDescription: 'line-clamp-none empty:hidden' }"
    />
  </section>
</template>
