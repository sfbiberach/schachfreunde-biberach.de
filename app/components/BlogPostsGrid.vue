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
  }[]
  authors?: Record<string, UserProps>
  showReadingTime?: boolean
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
      :title="article.title"
      :description="article.description"
      :authors="(article.resolvedAuthors ?? article.authors?.flatMap(username => authors?.[username] ?? []))?.map(withBlogAuthorAvatar)"
      variant="subtle"
      :ui="{ title: 'type-editorial line-clamp-2', description: 'line-clamp-3' }"
    >
      <template v-if="article.category || (showReadingTime && (article.date || article.readingMinutes))" #badge>
        <span v-if="article.category" class="text-sm text-muted">{{ config.categories?.[article.category]?.label || article.category }}</span>
        <ArticlePreviewMeta
          v-if="showReadingTime"
          :has-date="!!article.date"
          :reading-minutes="article.readingMinutes"
          class="text-xs"
        >
          <time v-if="article.date" :datetime="article.date">
            {{ formatPreviewDate(article.date) }}
            <template v-if="article.dateEnd && article.dateEnd !== article.date">
              - {{ formatPreviewDate(article.dateEnd) }}
            </template>
          </time>
        </ArticlePreviewMeta>
      </template>
      <template v-if="!showReadingTime" #date>
        <HArticleGridDate :article="article" />
      </template>
    </UBlogPost>
  </UPageGrid>
</template>
