<script setup lang="ts">
defineProps<{
  hasDate: boolean
  readingMinutes?: number
}>()
</script>

<template>
  <span v-if="hasDate || readingMinutes" class="inline-flex flex-wrap items-baseline gap-x-1.5 text-muted">
    <slot v-if="hasDate" />
    <span v-if="readingMinutes" class="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span v-if="hasDate" aria-hidden="true">·</span>
      <span>{{ readingMinutes }} Min. <span class="max-[374px]:sr-only">Lesezeit</span></span>
    </span>
  </span>
</template>
