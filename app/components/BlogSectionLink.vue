<script setup lang="ts">
const { archiveEnabled, app: { blogFilters } } = useAppConfig()
const route = useRoute()
const inArchive = computed(() => route.path.replace(/\/$/, '') === '/chronik')
</script>

<template>
  <UButton
    v-if="archiveEnabled"
    :to="inArchive ? '/blog' : '/chronik'"
    :label="inArchive ? 'Blog' : 'Chronik'"
    :size="blogFilters.size"
    color="neutral"
    variant="ghost"
  />
</template>
