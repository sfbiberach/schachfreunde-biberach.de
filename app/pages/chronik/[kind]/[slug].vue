<script setup lang="ts">
import type { BreadcrumbItem, UserProps } from '@nuxt/ui'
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
  throw createError({ statusCode: 404, statusMessage: 'Beitrag nicht gefunden', fatal: true })
}
const userCollection = useAppConfig().app.content.userCollection
const { data: authors } = await useAsyncData(
  () => `historical-archive:byline:${route.path}`,
  () => entry.value?.kind === 'berichte' ? resolveUsers(entry.value.item.authors ?? [], {}, userCollection) : Promise.resolve([]),
)
const displayAuthors = computed<UserProps[]>(() => entry.value?.kind === 'quellen'
  ? archiveSourceAuthors(entry.value.item).map(name => ({ name }))
  : (authors.value ?? []))
const isArticle = computed(() => entry.value?.kind === 'berichte' || entry.value?.item.archiveArticle === true)
const linkOrigin = useSiteConfig().url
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
const breadcrumbs: BreadcrumbItem[] = [
  { label: 'Chronik', to: '/chronik' },
]
</script>

<template>
  <BlogArticleDetail
    v-if="entry"
    :key="entry.item.path"
    :page="entry.item"
    :authors="displayAuthors"
    :breadcrumbs="breadcrumbs"
    :date-label="formatArchiveDate(entry.item.date)"
    :link-origin="linkOrigin"
    :readable="isArticle"
    :eyebrow="isArticle ? undefined : 'Quellenhinweis'"
    :editorial-actions="false"
    back-label="Zurück zur Chronik"
  >
    <template #context>
      <template v-if="entry.kind === 'quellen'">
        <DetailPageLink
          v-if="entry.item.issuePath"
          :to="entry.item.issuePath"
          label="Zum Bericht in der Chronik"
        />
        <DetailPageLink
          v-if="entry.item.sourceUrl"
          :to="archiveSourceLink(entry.item.sourceUrl, entry.item.sourcePage)"
          :label="sourceLabel"
          :title="entry.item.sourceTitle"
          icon="i-lucide-file-text"
          target="_blank"
        />
        <p v-else class="text-sm text-muted">
          {{ sourceLabel }}
        </p>
      </template>
      <DetailPageLink
        v-else
        to="https://github.com/sfbiberach/schachfreunde-biberach.de/issues/11"
        label="Alte Vereinsseite · Migrationsnachweis"
        icon="i-lucide-file-text"
        target="_blank"
      />
    </template>

    <template v-if="isArticle" #related>
      <ArticleRelatedNavigation
        title="Weitere Beiträge aus der Chronik"
        to="/chronik"
        :articles="neighbours"
      />
    </template>
  </BlogArticleDetail>
</template>
