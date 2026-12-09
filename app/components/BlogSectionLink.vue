<script setup lang="ts">
const { archiveEnabled, app: { blogFilters } } = useAppConfig()
const route = useRoute()
const inArchive = computed(() => route.path.replace(/\/$/, '') === '/blog/archiv')
</script>

<template>
  <UButton
    v-if="archiveEnabled"
    :to="inArchive ? '/blog' : '/blog/archiv'"
    :label="inArchive ? 'Blog' : 'Archiv'"
    :size="blogFilters.size"
    color="neutral"
    variant="link"
    class="min-h-11 min-w-11 justify-start px-0"
  />
</template>
