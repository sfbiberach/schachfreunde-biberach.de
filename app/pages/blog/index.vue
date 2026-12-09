<script setup lang="ts">
definePageMeta({
  heroWash: 'overview',
})

const { data: pageData } = await usePageContent({
  collection: 'page',
  path: '/blog',
})

usePageSeo(pageData)
useSiteOgImage(pageData, { kind: 'page', eyebrow: 'Blog' })
const { app: { overviewHero } } = useAppConfig()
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
        <BlogSectionNav />
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
