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
        .select('path', 'title', 'date')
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
  <section v-if="related?.articles.length" aria-labelledby="related-heading" class="border-t border-default pt-5 pb-16">
    <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="related-heading" class="text-xl font-semibold text-highlighted">
        {{ related.title }}
      </h2>
      <ULink :to="{ path: '/blog', query: related.query }" class="text-sm text-muted hover:underline">
        Alle anzeigen
      </ULink>
    </div>
    <ul class="grid gap-3 sm:grid-cols-2">
      <li v-for="article in related.articles" :key="article.path">
        <ULink :to="article.path" class="block rounded-md border border-default p-4 text-toned hover:bg-elevated hover:text-highlighted">
          {{ article.title }}
        </ULink>
      </li>
    </ul>
  </section>
</template>
