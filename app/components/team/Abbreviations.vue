<script setup lang="ts">
defineProps<{ question: string }>()
</script>

<template>
  <details class="group text-sm text-muted sm:hidden">
    <summary
      class="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-sm hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
    >
      {{ question }}
      <UIcon name="i-lucide-chevron-down" aria-hidden="true" class="size-4 shrink-0 group-open:rotate-180" />
    </summary>
    <p class="pb-2 text-toned">
      <slot />
    </p>
  </details>
</template>
