<script setup lang="ts">
const { archiveEnabled } = useAppConfig()
const route = useRoute()
const inArchive = computed(() => route.path.replace(/\/$/, '') === '/blog/archiv')
</script>

<template>
  <ULink
    v-if="archiveEnabled"
    :to="inArchive ? '/blog' : '/blog/archiv'"
    class="text-sm text-muted underline-offset-4 hover:text-highlighted hover:underline"
  >
    {{ inArchive ? 'Aktuelle Beiträge' : 'Zum Archiv' }}
  </ULink>
</template>
