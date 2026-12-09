<script setup lang="ts">
import type { Collections } from '@nuxt/content'

const props = defineProps<{ page: Collections['article'] }>()
const { data: related } = await useAsyncData(
  () => `related-articles:${props.page.path}`,
  async () => {
    const current = props.page
    const surroundings = queryCollectionItemSurroundings('article', current.path, {
      fields: ['description'],
    })
      .where('published', '=', true)
      .order('date', 'DESC')
      .order('path', 'ASC')
    if (current.category) {
      surroundings.where('category', '=', current.category)
    }

    return {
      title: current.category ? `Weitere Beiträge aus der Kategorie ${current.category}` : 'Weitere Beiträge',
      query: current.category ? { category: current.category } : {},
      articles: await surroundings,
    }
  },
)
</script>

<template>
  <section v-if="related?.articles.some(Boolean)" aria-labelledby="related-heading" class="flex flex-col gap-6 border-t border-default pt-12 pb-24">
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
