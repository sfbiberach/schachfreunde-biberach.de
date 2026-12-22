<script setup lang="ts">
definePageMeta({
  heroWash: 'detail',
})

const { data: page, error: pageError } = await usePageContent({
  collection: 'tournament',
})
checkPageLoad(pageError.value)
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: 'Turnier nicht gefunden', fatal: true })
}
usePageSeo(page)
useSiteOgImage(page, { kind: 'tournament' })

const route = useRoute()

const tournamentSlug = computed(() => {
  const param = route.params.slug
  if (Array.isArray(param)) {
    return param[0]
  }
  return param
})
const { config } = useVariant('article')
const itemsPerPage = computed(() => config.value.list?.itemsPerPage || 12)
const labelAll = computed(() => config.value.list?.labelAll || 'All')
const { page: reportsPage, selectedCategory, updateQuery } = useArticleListQuery({ labelAll })
const { data: reports, status: reportsStatus } = await useArticleList({
  collection: 'article',
  page: reportsPage,
  itemsPerPage,
  category: selectedCategory,
  labelAll,
  where: () => [{ field: 'tournament', operator: '=', value: tournamentSlug.value }],
  sort: { field: 'date', direction: 'DESC' },
})
watch(reportsPage, () => {
  updateQuery()
  if (import.meta.client) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
})

const copyBody = useTemplateRef<HTMLElement>('copyBody')
</script>

<template>
  <ArticleDetailLayout v-if="page" :page="page" collection="tournament" :copy-body="copyBody">
    <div ref="copyBody">
      <ContentRenderer :value="page" />
    </div>

    <template #related>
      <section aria-labelledby="tournament-reports" class="flex flex-col gap-6 border-t border-default pt-12 pb-12">
        <h2 id="tournament-reports" class="text-2xl font-semibold text-highlighted">
          Turnierberichte
        </h2>

        <BlogPostsGrid
          v-if="reports?.articles.length"
          :articles="reports.articles"
          :class="{ 'opacity-50 transition-opacity': reportsStatus === 'pending' }"
        />
        <p v-else-if="reportsStatus !== 'pending'" role="status" class="py-12 text-center text-muted">
          {{ config.list?.noResultsMessage }}
        </p>
        <UPagination
          v-if="reports && reports.total > itemsPerPage"
          v-model:page="reportsPage"
          :total="reports.total"
          :items-per-page="itemsPerPage"
          class="self-center"
        />
      </section>
    </template>
  </ArticleDetailLayout>
</template>
