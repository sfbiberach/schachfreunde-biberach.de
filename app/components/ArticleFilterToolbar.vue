<script setup lang="ts">
import type { ArticleOrder } from '~/utils/articleOrder'

const order = defineModel<ArticleOrder>({ required: true })
</script>

<template>
  <div
    role="group"
    aria-label="Filtern und sortieren"
    class="grid w-full min-w-0 grid-cols-2 items-center gap-2 sm:ms-auto sm:flex sm:w-auto sm:flex-wrap"
  >
    <ArticleOrderSelect v-model="order" class="min-w-0 sm:shrink-0" />
    <slot />
  </div>
</template>
