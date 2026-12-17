<script setup lang="ts">
const route = useRoute()

const heroTiers = {
  overview: { wash: 'opacity-35', accent: 'via-primary/50' },
  detail: { wash: 'opacity-25', accent: 'via-primary/40' },
} as const
const heroTier = computed(() => {
  const tier = route.meta.heroWash
  return tier === 'overview' || tier === 'detail' ? heroTiers[tier] : undefined
})
const heroBackgroundClass = computed(() => heroTier.value?.wash ?? (route.meta.heroBackground || 'opacity-30'))
</script>

<template>
  <HSiteHeader
    class="page-header"
    :navigation="{
      variant: 'link',
      ui: { linkLeadingIcon: 'hidden' },
    }"
  >
    <template #left>
      <ULink
        to="/"
        aria-label="Schachfreunde Heilbronn-Biberach 1978 e. V."
        class="flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-bold text-highlighted sm:text-xl"
      >
        <span aria-hidden="true" class="club-silhouette size-7 shrink-0 bg-current sm:size-8" />
        SF HN-Biberach
      </ULink>
    </template>
    <template #right>
      <UColorModeButton />
      <UContentSearchButton :tooltip="{ text: 'Suche', kbds: ['meta', 'K'], content: { align: 'center', side: 'bottom' } }" />
    </template>
  </HSiteHeader>

  <div
    aria-hidden="true"
    class="pointer-events-none relative h-0.5 bg-linear-to-r from-transparent to-transparent"
    :class="[heroTier?.accent ?? 'via-primary/50', route.path !== '/' && '-mb-px']"
  />

  <HeroBackground
    class="absolute w-full top-0 transition-all text-primary shrink-0 duration-400"
    :class="[heroBackgroundClass]"
  />
</template>

<style>
.page-header .club-silhouette {
  mask: url('/club-silhouette.svg') center / contain no-repeat;
}

.page-header {
  view-transition-name: page-header;
  contain: layout;
}
</style>
