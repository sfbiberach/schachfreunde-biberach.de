<script setup lang="ts">
import type { ArticleOrder } from '~/utils/articleOrder'

const order = defineModel<ArticleOrder>({ required: true })
const { app: { blogFilters } } = useAppConfig()
const options = [
  { label: 'Neueste zuerst', value: 'newest' },
  { label: 'Älteste zuerst', value: 'oldest' },
] satisfies { label: string, value: ArticleOrder }[]
</script>

<template>
  <USelect
    v-model="order"
    :items="options"
    :size="blogFilters.size"
    :ui="blogFilters.field"
    aria-label="Beiträge sortieren"
  />
</template>
