<script setup lang="ts">
import type { UserProps } from '@nuxt/ui'

defineProps<{
  articles: {
    path: string
    title: string
    description?: string
    date?: string
    dateEnd?: string
    category?: string
    authors?: string[]
    resolvedAuthors?: UserProps[]
  }[]
  authors?: Record<string, UserProps>
}>()
const { config } = useVariant('article')
</script>

<template>
  <UBlogPosts orientation="horizontal" :ui="{ base: 'sm:grid sm:grid-cols-2 lg:grid-cols-3' }">
    <UBlogPost
      v-for="article in articles"
      :key="article.path"
      :to="article.path"
      :title="article.title"
      :description="article.description"
      :authors="(article.resolvedAuthors ?? article.authors?.flatMap(username => authors?.[username] ?? []))?.map(withBlogAuthorAvatar)"
      variant="subtle"
      :ui="{ title: 'line-clamp-2', description: 'line-clamp-3' }"
    >
      <template v-if="article.category" #badge>
        <span class="text-sm text-muted">{{ config.categories?.[article.category]?.label || article.category }}</span>
      </template>
      <template #date>
        <HArticleGridDate :article="article" />
      </template>
    </UBlogPost>
  </UBlogPosts>
</template>
