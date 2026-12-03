<script setup lang="ts">
const props = defineProps<{
  name: string
  street: string
  locality: string
  entrance: string
}>()

const routeUrl = computed(() => {
  const destination = [props.name, props.street, props.locality].join(', ')
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
})
</script>

<template>
  <div>
    <p>
      {{ name }}, {{ street }}<br>
      {{ locality }}<br>
      {{ entrance }}
    </p>
    <ULink
      :to="routeUrl"
      external
      rel="noreferrer"
      class="mt-1 inline-flex min-h-8 items-center gap-1.5 rounded-sm text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
    >
      <UIcon name="i-lucide-signpost" class="size-4 shrink-0" aria-hidden="true" />
      Route in Google Maps
    </ULink>
  </div>
</template>
