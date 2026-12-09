<script setup lang="ts">
import type { ArticleOrder } from '~/utils/articleOrder'

const order = defineModel<ArticleOrder>({ required: true })
</script>

<template>
  <div role="group" aria-label="Filtern und sortieren" class="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
    <ArticleOrderSelect v-model="order" class="min-w-0 self-start sm:shrink-0 sm:self-auto" />
    <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] items-center gap-2 sm:flex">
      <slot />
    </div>
  </div>
</template>
