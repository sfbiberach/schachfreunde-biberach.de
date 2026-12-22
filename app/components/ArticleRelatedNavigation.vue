<script setup lang="ts">
import type { ContentSurroundLink } from '@nuxt/ui'
import type { RouteLocationRaw } from 'vue-router'

const props = defineProps<{
  title: string
  to?: RouteLocationRaw
  articles?: ({ path: string, title: string, description?: string } | null)[]
}>()

// Nuxt UI renders a missing neighbour as an empty cell but its prop type omits null.
const surround = computed(() => props.articles as ContentSurroundLink[])
</script>

<template>
  <section
    v-if="$slots.default || articles?.some(Boolean)"
    aria-labelledby="related-heading"
    class="flex flex-col gap-6 border-t border-default pt-12 pb-24"
    :class="{ 'not-has-[a]:hidden': $slots.default }"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="related-heading" class="text-2xl font-semibold text-highlighted">
        {{ title }}
      </h2>
      <ULink v-if="to" :to="to" class="text-sm text-muted hover:underline">
        Alle anzeigen
      </ULink>
    </div>
    <slot>
      <UContentSurround
        :surround="surround"
        :ui="{ linkTitle: 'whitespace-normal overflow-visible', linkDescription: 'line-clamp-none empty:hidden' }"
      />
    </slot>
  </section>
</template>
