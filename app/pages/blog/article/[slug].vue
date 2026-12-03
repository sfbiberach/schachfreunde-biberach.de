<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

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
const seriesItems = computed<DropdownMenuItem[]>(() => (articleSeries.value ?? []).map(entry => ({
  label: entry.title,
  ...(entry.current
    ? { type: 'label', slot: 'current' }
    : { to: entry.path }),
})))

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

    <template #header>
      <div v-if="tournamentLink" class="ml-auto flex max-w-full">
        <UFieldGroup v-if="seriesItems.length" class="max-w-full">
          <UButton
            :to="tournamentLink"
            icon="i-ph-trophy"
            variant="solid"
            color="neutral"
            class="min-h-11 min-w-0 text-left"
            :ui="{ label: 'whitespace-normal wrap-break-word' }"
            :label="tournamentTitle"
          />
          <UDropdownMenu
            v-if="page?.seriesSeason"
            :items="seriesItems"
            :content="{ align: 'end', sideOffset: 6, collisionPadding: 12 }"
            :ui="{
              content: 'w-80 max-w-[calc(100vw-1.5rem)]',
              item: 'min-h-11',
              itemLabel: 'whitespace-normal wrap-break-word',
              label: 'rounded-md bg-elevated px-2 py-2',
            }"
          >
            <UButton
              type="button"
              icon="i-lucide-chevron-down"
              color="neutral"
              variant="solid"
              :aria-label="`Berichte der Serie ${page.seriesSeason}`"
              class="size-11 shrink-0 justify-center border-l border-current/20"
            />

            <template #current>
              <span aria-current="page" class="flex items-start gap-2 whitespace-normal text-highlighted">
                <UIcon name="i-lucide-check" class="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <span class="min-w-0 wrap-break-word">
                  <span class="block text-xs text-muted">Aktueller Bericht</span>
                  <span>{{ page.title }}</span>
                </span>
              </span>
            </template>
          </UDropdownMenu>
        </UFieldGroup>
        <UButton
          v-else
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
