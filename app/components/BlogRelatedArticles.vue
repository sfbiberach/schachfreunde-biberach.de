<script setup lang="ts">
import type { Collections } from '@nuxt/content'

const props = defineProps<{ page: Collections['article'] }>()
const { data: related } = await useAsyncData(
  () => `related-articles:${props.page.path}`,
  async () => {
    const current = props.page
    for (const field of ['tournament', 'category'] as const) {
      const value = current[field]
      if (!value) {
        continue
      }
      const candidates = await queryCollection('article')
        .where('published', '=', true)
        .where(field, '=', value)
        .where('path', '<>', current.path)
        .select('path', 'title', 'description', 'date')
        .order('date', 'DESC')
        .order('path', 'ASC')
        .all()
      if (candidates.length) {
        const distance = (date?: string) => Math.abs(Date.parse(date || '') - Date.parse(current.date || '')) || 0
        const articles = candidates.sort((a, b) => distance(a.date) - distance(b.date)).slice(0, 2)
        return {
          title: field === 'tournament' ? 'Weitere Turnierberichte' : `Weitere Beiträge aus ${value}`,
          query: { [field]: value },
          articles,
        }
      }
    }
    return { title: '', query: {}, articles: [] }
  },
)
</script>

<template>
  <section v-if="related?.articles.length" aria-labelledby="related-heading" class="flex flex-col gap-6 border-t border-default pt-12 pb-24">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="related-heading" class="text-2xl font-semibold text-highlighted">
        {{ related.title }}
      </h2>
      <ULink :to="{ path: '/blog', query: related.query }" class="text-sm text-muted hover:underline">
        Alle anzeigen
      </ULink>
    </div>
    <UContentSurround
      :surround="related.articles"
      :ui="{ linkTitle: 'whitespace-normal overflow-visible', linkDescription: 'line-clamp-none empty:hidden' }"
    />
  </section>
</template>
