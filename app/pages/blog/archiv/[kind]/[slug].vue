<script setup lang="ts">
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
            <span class="font-medium text-primary">{{ entry.kind === 'berichte' ? 'Vereinsbericht' : entry.item.archiveArticle ? 'Archivartikel' : 'Quellenhinweis' }}</span>
            <template v-if="entry.item.category">
              <span aria-hidden="true">·</span>
              <span>{{ entry.item.category }}</span>
            </template>
            <span aria-hidden="true">·</span>
            <time :datetime="entry.item.date">{{ formatArchiveDate(entry.item.date) }}</time>
          </div>
        </template>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <template v-if="entry.kind === 'quellen'">
            <span v-if="entry.item.author">{{ entry.item.author }}</span>
            <span v-else>Autorenschaft nicht belegt</span>
          </template>
          <template v-else>
            <span v-if="!authors?.length">Autorenschaft nicht belegt</span>
            <UUser v-for="author in authors" :key="author.name" v-bind="withBlogAuthorAvatar(author)" />
          </template>
        </div>
      </UPageHeader>

      <UPage>
        <UPageBody class="pb-20">
          <div class="blog-reading-body min-w-0 overflow-x-auto">
            <ContentRenderer :value="entry.item" />
          </div>
          <UPageCard
            v-if="entry.kind === 'quellen'"
            title="Originalquelle"
            :description="entry.item.sourceTitle"
            icon="i-lucide-file-text"
            variant="subtle"
            class="max-w-prose"
          >
            <template #footer>
              <UButton
                :to="archiveSourceLink(entry.item.sourceUrl, entry.item.sourcePage)"
                color="neutral"
                variant="outline"
                trailing-icon="i-lucide-external-link"
              >
                <template v-if="entry.item.sourcePage">
                  PDF öffnen · {{ entry.item.sourceEndPage && entry.item.sourceEndPage > entry.item.sourcePage ? `Seiten ${entry.item.sourcePage}–${entry.item.sourceEndPage}` : `Seite ${entry.item.sourcePage}` }}
                </template>
                <template v-else>
                  Original öffnen
                </template>
              </UButton>
            </template>
          </UPageCard>
          <footer class="mt-16 border-t border-default pt-6">
            <UButton to="/blog/archiv" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">
              Zum historischen Archiv
            </UButton>
          </footer>
        </UPageBody>
        <template v-if="entry.kind === 'berichte'" #right>
          <HToc v-if="toc" :links="toc.links" :title="toc.title" />
        </template>
      </UPage>
    </UContainer>
  </NuxtLayout>
</template>
