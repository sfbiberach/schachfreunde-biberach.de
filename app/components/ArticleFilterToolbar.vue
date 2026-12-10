<script setup lang="ts">
import type { ArticleOrder } from '~/utils/articleOrder'

const order = defineModel<ArticleOrder>({ required: true })
</script>

<template>
  <div
    v-if="$slots.facets"
    role="group"
    aria-label="Filtern und sortieren"
    class="flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between"
  >
    <div class="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
      <ArticleOrderSelect v-model="order" class="min-w-0 self-start sm:shrink-0 sm:self-auto" />
      <div class="grid min-w-0 grid-cols-2 items-center gap-2 sm:flex">
        <slot name="facets" />
      </div>
    </div>
    <div class="min-w-0 shrink-0 md:w-56 lg:w-64">
      <slot />
    </div>
  </div>
  <div v-else role="group" aria-label="Filtern und sortieren" class="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
    <ArticleOrderSelect v-model="order" class="min-w-0 self-start sm:shrink-0 sm:self-auto" />
    <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] items-center gap-2 sm:flex">
      <slot />
    </div>
  </div>
</template>
