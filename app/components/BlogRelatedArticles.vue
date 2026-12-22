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
  <ArticleRelatedNavigation
    v-if="related"
    :title="related.title"
    :to="{ path: '/blog', query: related.query }"
    :articles="related.articles"
  />
</template>
