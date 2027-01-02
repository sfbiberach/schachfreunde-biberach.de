<script setup lang="ts">
const { app: { blogFilters } } = useAppConfig()
</script>

<template>
  <UTooltip text="RSS-Feed öffnen">
    <UButton
      to="/blog/rss.xml"
      target="_blank"
      external
      color="neutral"
      variant="ghost"
      :size="blogFilters.size"
      icon="i-lucide-rss"
      aria-label="RSS-Feed öffnen"
      square
      class="shrink-0"
    />
  </UTooltip>
</template>
