<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-50',
})

const { data: page } = await usePageContent({
  collection: 'tournament',
})
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: `tournament ${useRoute().path} not found`, fatal: true })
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
</script>

<template>
  <ArticleDetailLayout v-if="page" :page="page" collection="tournament">
    <ContentRenderer v-if="page" :value="page" />

    <template #related>
      <section aria-labelledby="tournament-reports" class="flex flex-col gap-6 border-t border-default pt-12 pb-12">
        <h2 id="tournament-reports" class="text-2xl font-semibold text-highlighted">
          Turnierberichte
        </h2>

        <HArticleGrid
          collection="article"
          :where="[{ field: 'tournament', operator: '=', value: tournamentSlug }]"
          :sort="{ field: 'date', direction: 'DESC' }"
        />
      </section>
    </template>
  </ArticleDetailLayout>
</template>
