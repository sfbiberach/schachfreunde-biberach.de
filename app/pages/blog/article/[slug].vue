<script setup lang="ts">
const { data: page } = await usePageContent({
  collection: 'article',
})
useSiteOgImage(page, { kind: 'article' })

const { data: tournament } = await useAsyncData(
  `tournament:${page.value?.tournament}`,
  async () => {
    if (!page.value?.tournament) {
      return null
    }
    return queryCollection('tournament')
      .where('path', 'LIKE', `%${page.value.tournament}`)
      .first()
  },
  { watch: [() => page.value?.tournament] },
)

const route = useRoute()
const { data: articleSeries } = await useAsyncData(
  () => `article-series:${page.value?.path ?? route.path}`,
  async () => {
    const current = page.value
    if (!current?.tournament || !current.seriesSeason || !current.published) {
      return resolveArticleSeries(current, [])
    }

    const candidates = await queryCollection('article')
      .where('tournament', '=', current.tournament)
      .where('seriesSeason', '=', current.seriesSeason)
      .where('published', '=', true)
      .select('path', 'title', 'tournament', 'seriesSeason', 'date', 'published')
      .all()

    return resolveArticleSeries(current, candidates)
  },
  { deep: false },
)

const tournamentLink = computed(() => tournament.value?.path)
const tournamentTitle = computed(() => tournament.value?.title)

const { config } = useVariant('article')

if (import.meta.client) {
  watch(
    [() => page.value?.category, config],
    ([category, cfg]) => {
      const color = category ? cfg?.categories?.[category]?.color : undefined
      usePrimaryColor(color)
    },
    { immediate: true },
  )
}
</script>

<template>
  <NuxtLayout name="article">
    <ContentRenderer v-if="page" :value="page" />
    <ArticleSeriesNavigation
      v-if="page?.seriesSeason && articleSeries && (articleSeries.previous || articleSeries.next)"
      :season="page.seriesSeason"
      :previous="articleSeries.previous"
      :next="articleSeries.next"
    />

    <template #header>
      <div v-if="tournamentLink" class="ml-auto flex">
        <UButton
          :to="tournamentLink"
          icon="i-ph-trophy"
          variant="solid"
          color="neutral"
        >
          {{ tournamentTitle }}
        </UButton>
      </div>
    </template>
  </NuxtLayout>
</template>
