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
    >
      <template #description>
        {{ header.description }}

        <div class="mt-4">
          <UButton
            to="/blog/rss.xml"
            color="neutral"
            external
            icon="i-lucide-rss"
            variant="subtle"
            size="xs"
            target="_blank"
          >
            RSS
          </UButton>
        </div>
      </template>
    </UPageHero>

    <UContainer v-if="pageData">
      <UPageBody>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
