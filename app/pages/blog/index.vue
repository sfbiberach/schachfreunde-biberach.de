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
const header = computed(() => resolvePageHeader(pageData.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      :title="header.title"
      :description="header.description"
      headline="Schachfreunde Biberach"
    />

    <UContainer v-if="pageData">
      <UPageBody>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
