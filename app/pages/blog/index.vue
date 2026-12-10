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
const { archiveEnabled, app: { overviewHero } } = useAppConfig()
const header = computed(() => resolvePageHeader(pageData.value))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      :title="header.title"
      :description="header.description"
      :ui="overviewHero"
      :links="archiveEnabled ? [{ label: 'Chronik', to: '/chronik', color: 'neutral', variant: 'outline' }] : undefined"
    />

    <UContainer v-if="pageData">
      <UPageBody>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
