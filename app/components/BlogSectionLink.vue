<script setup lang="ts">
const { archiveEnabled, app: { blogFilters } } = useAppConfig()
const route = useRoute()
const inArchive = computed(() => route.path.replace(/\/$/, '') === '/blog/archiv')
</script>

<template>
  <UButton
    v-if="archiveEnabled"
    :to="inArchive ? '/blog' : '/blog/archiv'"
    :label="inArchive ? 'Zum Blog' : 'Archiv'"
    :size="blogFilters.size"
    color="neutral"
    variant="ghost"
  />
</template>
