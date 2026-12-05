<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/mannschaften',
})

const { data: teams } = await useAsyncData('team-directory', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title', 'description', 'date', 'dateEnd').all().then(entries => entries.sort(compareTeamStems)))

if (import.meta.prerender && teams.value) {
  prerenderRoutes(teams.value.map(team => team.path))
}

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Spielbetrieb' })
const overviewHero = useAppConfig().app.overviewHero
const header = computed(() => resolvePageHeader(page.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      v-bind="(header as any)"
      :ui="{ ...header.ui, ...overviewHero }"
    />

    <UContainer v-if="page">
      <UPageBody>
        <UBlogPosts orientation="horizontal" :ui="{ base: 'sm:grid sm:grid-cols-2 lg:grid-cols-3' }">
          <UBlogPost
            v-for="team in teams"
            :key="team.path"
            :to="team.path"
            :title="team.title"
            :description="team.description"
            variant="subtle"
            :ui="{ title: 'line-clamp-2', description: 'line-clamp-3' }"
          >
            <template #date>
              <HArticleGridDate :article="team" />
            </template>
          </UBlogPost>
        </UBlogPosts>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
