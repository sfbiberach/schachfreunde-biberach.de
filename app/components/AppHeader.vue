<script setup lang="ts">
const route = useRoute()
const heroWashClasses = { overview: 'opacity-35', detail: 'opacity-25' } as const
const heroBackgroundClass = computed(() => {
  const wash = route.meta.heroWash
  return wash === 'overview' || wash === 'detail' ? heroWashClasses[wash] : route.meta.heroBackground || 'opacity-30'
})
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
        <UIcon name="i-ph-horse-duotone" aria-hidden="true" class="size-7 shrink-0 sm:size-8" />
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
    class="pointer-events-none relative h-0.5 bg-linear-to-r from-transparent via-primary/50 to-transparent"
    :class="route.path !== '/' && '-mb-px'"
  />

  <HeroBackground
    class="absolute w-full top-0 transition-all text-primary shrink-0 duration-400"
    :class="[heroBackgroundClass]"
  />
</template>

<style>
.page-header {
  view-transition-name: page-header;
  contain: layout;
}
</style>
