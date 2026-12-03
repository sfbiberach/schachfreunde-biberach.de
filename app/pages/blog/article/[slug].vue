<script setup lang="ts">
import { articleReadingProgressKey, estimateArticleReadingMinutes } from '~/utils/articleReadingTime'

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

const tournamentLink = computed(() => tournament.value?.path)
const tournamentTitle = computed(() => tournament.value?.title)

const { config } = useVariant('article')
const articleBody = useTemplateRef<HTMLElement>('articleBody')
const readingMinutes = computed(() => estimateArticleReadingMinutes(page.value?.body))
provide(articleReadingProgressKey, { target: articleBody, minutes: readingMinutes })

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
    <div v-if="page" ref="articleBody">
      <ContentRenderer :value="page" />
    </div>

    <template #header>
      <div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <BlogArticleActions
          v-if="page"
          :body="articleBody"
          :title="page.title ?? ''"
          :path="page.path"
          :reading-minutes="readingMinutes"
        />

        <UButton
          v-if="tournamentLink"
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
