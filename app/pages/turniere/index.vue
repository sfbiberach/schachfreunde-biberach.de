<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/turniere',
})

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Veranstaltungen' })
const overviewHero = useAppConfig().app.overviewHero
const header = computed(() => resolvePageHeader(page.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      v-bind="(header as any)"
      :ui="{ ...header.ui, ...overviewHero }"
    />

    <UContainer v-if="page">
      <UPageBody>
        <HArticleGrid collection="tournament">
          <template #date="{ article }">
            <HArticleGridDate :article="article" />
          </template>
        </HArticleGrid>
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
