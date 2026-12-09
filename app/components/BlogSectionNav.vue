<script setup lang="ts">
const { archiveEnabled } = useAppConfig()
const route = useRoute()
const currentPath = computed(() => route.path.replace(/\/$/, ''))
const links = [
  { label: 'Aktuell', to: '/blog' },
  { label: 'Archiv', to: '/blog/archiv' },
]
</script>

<template>
  <nav v-if="archiveEnabled" aria-label="Blogbereiche" class="mb-6 flex flex-wrap items-center gap-1">
    <UButton
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      :label="link.label"
      :variant="currentPath === link.to ? 'soft' : 'ghost'"
      :aria-current="currentPath === link.to ? 'page' : undefined"
      color="neutral"
      size="sm"
    />
  </nav>
</template>
