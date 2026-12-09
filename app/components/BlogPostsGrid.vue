<script setup lang="ts">
import type { UserProps } from '@nuxt/ui'

defineProps<{
  articles: {
    path: string
    title: string
    description?: string
    date?: string
    dateEnd?: string
    readingMinutes?: number
    category?: string
    authors?: string[]
    resolvedAuthors?: UserProps[]
    previewType?: string
    previewLabel?: string
    previewDate?: string
  }[]
  authors?: Record<string, UserProps>
  showReadingTime?: boolean
  noPrefetch?: boolean
}>()
const { config } = useVariant('article')
const { app: { date } } = useAppConfig()
const dateFormatter = new Intl.DateTimeFormat(date.locale, { ...date.options as Intl.DateTimeFormatOptions, timeZone: 'UTC' })

function formatPreviewDate(date: string) {
  return dateFormatter.format(new Date(date))
}
</script>

<template>
  <UPageGrid>
    <UBlogPost
      v-for="article in articles"
      :key="article.path"
      :to="article.path"
      :no-prefetch="noPrefetch || undefined"
      :title="article.title"
      :description="article.description"
      :authors="(article.resolvedAuthors ?? article.authors?.flatMap(username => authors?.[username] ?? []))?.map(withBlogAuthorAvatar)"
      variant="subtle"
      :ui="{ title: 'type-editorial line-clamp-2', description: 'line-clamp-3' }"
    >
      <template v-if="showReadingTime && (article.previewLabel || article.category || article.date || article.readingMinutes)" #badge>
        <span class="inline-flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-muted">
          <span v-if="article.previewLabel || article.category" class="text-sm">{{ article.previewLabel || (article.category && (config.categories?.[article.category]?.label || article.category)) }}</span>
          <span v-if="article.previewType" class="text-xs">{{ article.previewType }}</span>
          <span v-if="(article.previewLabel || article.category) && (article.date || article.readingMinutes)" aria-hidden="true" class="text-xs">·</span>
          <ArticlePreviewMeta :has-date="!!article.date" :reading-minutes="article.readingMinutes" class="text-xs">
            <time v-if="article.date" :datetime="article.date">
              {{ article.previewDate || formatPreviewDate(article.date) }}
              <template v-if="article.dateEnd && article.dateEnd !== article.date">
                - {{ formatPreviewDate(article.dateEnd) }}
              </template>
            </time>
          </ArticlePreviewMeta>
        </span>
      </template>
      <template v-else-if="!showReadingTime && article.category" #badge>
        <span class="text-sm text-muted">{{ config.categories?.[article.category]?.label || article.category }}</span>
      </template>
      <template v-if="!showReadingTime" #date>
        <HArticleGridDate :article="article" />
      </template>
    </UBlogPost>
  </UPageGrid>
</template>
