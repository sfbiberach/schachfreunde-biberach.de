<script setup lang="ts">
definePageMeta({
  heroBackground: 'opacity-30',
})

const { data: pageData } = await usePageContent({
  collection: 'page',
  path: '/blog',
})

useHead({ htmlAttrs: { class: 'blog-theme' } })
usePageSeo(pageData)
useSiteOgImage(pageData, { kind: 'page', eyebrow: 'Blog' })
const overviewHero = useAppConfig().app.overviewHero
const header = computed(() => resolvePageHeader(pageData.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      :title="header.title"
      :description="header.description"
      :ui="overviewHero"
    />

    <UContainer v-if="pageData">
      <UPageBody>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
