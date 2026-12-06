<script setup lang="ts">
import type { Collections } from '@nuxt/content'
import type { NavigationMenuItem } from '@nuxt/ui'

const props = defineProps<{ page: Collections['content'] }>()
const links: NavigationMenuItem[] = [
  { label: 'Impressum', to: '/impressum', exact: true },
  { label: 'Datenschutz', to: '/datenschutz', exact: true },
]

usePageSeo(toRef(props, 'page'))

const appConfig = useAppConfig()
const header = computed(() => resolvePageHeader(props.page))
const toc = computed(() => props.page.toc === false ? [] : props.page.body?.toc?.links ?? [])
const tocTitle = computed(() => props.page.body?.toc?.title || appConfig.app.toc?.title || 'Inhaltsverzeichnis')
const tocUi = {
  root: 'static mx-0 px-0 sm:mx-0 sm:px-0 lg:sticky',
  container: 'pt-2 sm:pt-2 lg:py-8',
  linkText: 'whitespace-normal',
}
</script>

<template>
  <UContainer>
    <UPageHeader v-if="header" v-bind="header" />
    <UNavigationMenu
      :items="links"
      color="neutral"
      orientation="horizontal"
      aria-label="Rechtliches"
      class="mb-4 lg:hidden"
    />

    <UContentToc
      v-if="toc.length"
      :links="toc"
      :title="tocTitle"
      :ui="tocUi"
      role="region"
      :aria-label="tocTitle"
      class="lg:hidden"
    />

    <UPage :ui="{ center: 'min-w-0' }">
      <template #left>
        <div class="hidden lg:sticky lg:top-24 lg:block lg:pt-8">
          <UNavigationMenu
            :items="links"
            color="neutral"
            orientation="vertical"
            aria-label="Rechtliches"
          />
        </div>
      </template>

      <UPageBody class="max-w-prose [overflow-wrap:anywhere] [&_[id]]:scroll-mt-24">
        <ContentRenderer :value="page" class="h-content" />
      </UPageBody>

      <template v-if="toc.length" #right>
        <UContentToc
          :links="toc"
          :title="tocTitle"
          :ui="tocUi"
          role="region"
          :aria-label="tocTitle"
          class="hidden lg:flex"
        />
      </template>
    </UPage>
  </UContainer>
</template>
