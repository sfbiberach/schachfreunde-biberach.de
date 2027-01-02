<script setup lang="ts">
const props = defineProps<{ path: string }>()
const { teamLink } = useTeamLink()
const { config } = useVariant('team')

// HSurround passes raw paths straight through. Keep the same data key and
// enrich only the two links, never the shared Nuxt Content result.
const { data } = await useAsyncData(`surround-team-${props.path}`, () =>
  queryCollectionItemSurroundings('team', props.path, { fields: ['description', 'published'] })
    .where('published', '=', true)
    .order('teamOrder', 'ASC'))

const links = computed(() => data.value?.map(item => item && { ...item, path: teamLink(item.path) }))
</script>

<template>
  <div v-if="links?.some(Boolean)">
    <UContentSurround
      :surround="links"
      :prev-icon="config.surround?.prevIcon"
      :next-icon="config.surround?.nextIcon"
    />
  </div>
</template>
