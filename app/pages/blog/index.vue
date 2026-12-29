<script setup lang="ts">
import { overviewAction } from '~/utils/overviewAction'

definePageMeta({
  heroWash: 'overview',
})

const { data: pageData, error: pageError } = await usePageContent({
  collection: 'page',
  path: '/blog',
})
checkPageLoad(pageError.value)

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
      :links="archiveEnabled ? [{ ...overviewAction, label: 'Chronik', to: '/chronik', icon: 'i-lucide-history' }] : undefined"
      :ui="overviewHero"
    />

    <UContainer v-if="pageData">
      <UPageBody>
        <BlogDiscovery />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
