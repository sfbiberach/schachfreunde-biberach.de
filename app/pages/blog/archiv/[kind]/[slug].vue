<script setup lang="ts">
definePageMeta({ heroWash: 'detail' })
const route = useRoute()
const { data: entry } = await useAsyncData(
  () => `historical-archive:${route.path}`,
  async () => {
    if (route.params.kind === 'quellen') {
      const item = await queryCollection('archiveSource').path(route.path).first()
      return item ? { kind: 'quellen' as const, item } : null
    }
    if (route.params.kind === 'berichte') {
      const item = await queryCollection('archiveReport').path(route.path).where('published', '=', false).first()
      if (item) {
        const authors = await resolveUsers(item.authors ?? [], {}, useAppConfig().app.content.userCollection)
        return { kind: 'berichte' as const, item, authors }
      }
    }
    return null
  },
)
if (!entry.value) {
  throw createError({ statusCode: 404, statusMessage: 'Archiveintrag nicht gefunden', fatal: true })
}
useSeoMeta({ title: () => entry.value?.item.title, robots: 'noindex, nofollow' })
</script>

<template>
  <NuxtLayout v-if="entry">
    <UContainer>
      <UPageHeader :title="entry.item.title" :description="entry.item.description">
        <template #headline>
          <UButton to="/blog/archiv" color="neutral" variant="link" icon="i-lucide-arrow-left" class="px-0">
            Zum historischen Archiv
          </UButton>
        </template>
      </UPageHeader>
      <UPageBody>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
          <UBadge color="neutral" variant="subtle">
            {{ entry.kind === 'quellen' ? 'Quellenhinweis' : 'Vereinsbericht' }}
          </UBadge>
          <time :datetime="entry.item.date">{{ formatArchiveDate(entry.item.date) }}</time>
          <span v-if="entry.item.category">{{ entry.item.category }}</span>
          <template v-if="entry.kind === 'quellen'">
            <span v-if="entry.item.author">Von {{ entry.item.author }}</span>
            <span v-else>Autorenschaft nicht belegt</span>
          </template>
          <template v-else>
            <span v-if="!entry.authors.length">Autorenschaft nicht belegt</span>
            <UUser v-for="author in entry.authors" :key="author.name" v-bind="author" size="xs" />
          </template>
        </div>

        <UPageCard
          v-if="entry.kind === 'quellen'"
          title="Originalquelle"
          :description="entry.item.sourceTitle"
        >
          <template #footer>
            <UButton
              :to="archiveSourceLink(entry.item.sourceUrl, entry.item.sourcePage)"
              color="neutral"
              variant="outline"
              trailing-icon="i-lucide-external-link"
            >
              PDF öffnen · Seite {{ entry.item.sourcePage }}
            </UButton>
          </template>
        </UPageCard>
        <div class="blog-reading-body min-w-0 max-w-prose overflow-x-auto">
          <ContentRenderer :value="entry.item" />
        </div>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
