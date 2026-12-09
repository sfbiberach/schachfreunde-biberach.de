<script setup lang="ts">
import { archiveArticleSurround, archiveOriginLabel, archiveSourceAuthors, archiveSourceLink, formatArchiveDate, queryArchiveCollection } from '~/utils/historicalArchive'

definePageMeta({ heroWash: 'detail' })
const route = useRoute()
const { data: entry } = await useAsyncData(
  () => `historical-archive:${route.path}`,
  async () => {
    if (route.params.kind === 'quellen') {
      const item = await queryArchiveCollection('archiveSource').path(route.path).first()
      return item ? { kind: 'quellen' as const, item } : null
    }
    if (route.params.kind === 'berichte') {
      const item = await queryArchiveCollection('archiveReport').path(route.path).where('published', '=', false).first()
      return item ? { kind: 'berichte' as const, item } : null
    }
    return null
  },
)
if (!entry.value) {
  throw createError({ statusCode: 404, statusMessage: 'Archiveintrag nicht gefunden', fatal: true })
}
const userCollection = useAppConfig().app.content.userCollection
const { data: authors } = await useAsyncData(
  () => `historical-archive:byline:${route.path}`,
  () => entry.value?.kind === 'berichte' ? resolveUsers(entry.value.item.authors ?? [], {}, userCollection) : Promise.resolve([]),
)
const sourceAuthors = computed(() => entry.value?.kind === 'quellen' ? archiveSourceAuthors(entry.value.item) : [])
const sourceLabel = computed(() => {
  const value = entry.value
  if (value?.kind !== 'quellen') {
    return ''
  }
  const { sourceTitle, sourcePage, sourceEndPage } = value.item
  const label = archiveOriginLabel({ kind: value.kind, sourceTitle })
  if (!sourcePage) {
    return label
  }
  const range = sourceEndPage && sourceEndPage > sourcePage ? `–${sourceEndPage}` : ''
  return `${label}, S. ${sourcePage}${range}`
})
const { data: surround } = await useAsyncData(
  () => 'historical-archive:article-navigation',
  async () => {
    const [sources, reports] = await Promise.all([
      queryArchiveCollection('archiveSource').select('path', 'title', 'description', 'date', 'archiveArticle').where('archiveArticle', '=', true).all(),
      queryArchiveCollection('archiveReport').select('path', 'title', 'description', 'date').where('published', '=', false).all(),
    ])
    return [
      ...sources.map(item => ({ ...item, kind: 'quellen' as const })),
      ...reports.map(item => ({ ...item, kind: 'berichte' as const })),
    ]
  },
)
const neighbours = computed(() => entry.value && surround.value ? archiveArticleSurround(surround.value, entry.value.item.path) : [])
useSeoMeta({ title: () => entry.value?.item.title, robots: 'noindex, nofollow' })
const breadcrumbs = computed(() => [
  { label: 'Blog', to: '/blog', icon: 'i-lucide-newspaper' },
  { label: 'Historisches Archiv', to: '/blog/archiv' },
  { label: entry.value?.item.title ?? '' },
])
const toc = computed(() => {
  const value = entry.value
  return value?.kind === 'berichte' && value.item.toc !== false && value.item.body?.toc?.links?.length
    ? value.item.body.toc
    : undefined
})
</script>

<template>
  <NuxtLayout v-if="entry">
    <UContainer>
      <UPageHeader :title="entry.item.title" :description="entry.item.description" :ui="{ headline: 'flex flex-col items-start gap-y-8 max-sm:mb-4 max-sm:gap-y-4' }">
        <template #headline>
          <UBreadcrumb :items="breadcrumbs" class="hidden max-w-full lg:block" />
          <UButton to="/blog/archiv" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0 lg:hidden">
            Zum historischen Archiv
          </UButton>
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted">
            <template v-if="entry.kind === 'quellen'">
              <ULink
                :to="archiveSourceLink(entry.item.sourceUrl, entry.item.sourcePage)"
                :title="entry.item.sourceTitle"
                class="font-medium text-primary hover:underline"
              >
                {{ sourceLabel }}
              </ULink>
              <template v-if="!entry.item.archiveArticle">
                <span aria-hidden="true">·</span>
                <span>Quellenhinweis</span>
              </template>
            </template>
            <span v-else class="font-medium text-primary">Vereinsblog</span>
            <span aria-hidden="true">·</span>
            <time :datetime="entry.item.date">{{ formatArchiveDate(entry.item.date) }}</time>
          </div>
        </template>
        <div v-if="sourceAuthors.length || authors?.length" class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted" aria-label="Autorenschaft">
          <template v-if="entry.kind === 'quellen'">
            <span v-for="author in sourceAuthors" :key="author">{{ author }}</span>
          </template>
          <template v-else>
            <UUser v-for="author in authors" :key="author.name" v-bind="withBlogAuthorAvatar(author)" />
          </template>
        </div>
      </UPageHeader>

      <UPage>
        <UPageBody class="pb-20">
          <div class="blog-reading-body min-w-0 overflow-x-auto">
            <ContentRenderer :value="entry.item" />
          </div>
          <footer class="mt-16 border-t border-default pt-6">
            <UButton to="/blog/archiv" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">
              Alle Archiveinträge
            </UButton>
            <nav v-if="neighbours.some(Boolean)" aria-label="Weitere Archivartikel" class="mt-4">
              <UContentSurround
                :surround="neighbours"
                :ui="{ linkTitle: 'whitespace-normal overflow-visible', linkDescription: 'line-clamp-none empty:hidden' }"
              />
            </nav>
          </footer>
        </UPageBody>
        <template v-if="entry.kind === 'berichte'" #right>
          <HToc v-if="toc" :links="toc.links" :title="toc.title" />
        </template>
      </UPage>
    </UContainer>
  </NuxtLayout>
</template>
