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
const { app: { overviewHero }, archiveEnabled } = useAppConfig()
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
        <div v-if="archiveEnabled" class="mb-6 flex justify-end">
          <UButton to="/blog/archiv" color="neutral" variant="outline" icon="i-lucide-archive">
            Historisches Archiv
          </UButton>
        </div>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
