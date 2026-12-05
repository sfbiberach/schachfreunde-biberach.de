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
</script>

<template>
  <UContainer>
    <UPageHeader v-if="header" v-bind="header" />
    <UPage :ui="{ left: 'order-first lg:order-none', center: 'order-3 min-w-0 lg:order-none', right: 'order-2 lg:order-last' }">
      <template #left>
        <div class="mb-3 lg:sticky lg:top-24 lg:mb-0 lg:pt-8">
          <UNavigationMenu
            :items="links"
            color="neutral"
            orientation="horizontal"
            aria-label="Rechtliches"
            class="lg:hidden"
          />
          <UNavigationMenu
            :items="links"
            color="neutral"
            orientation="vertical"
            aria-label="Rechtliches"
            class="hidden lg:block"
          />
        </div>
      </template>

      <UPageBody class="max-w-prose [overflow-wrap:anywhere] [&_[id]]:scroll-mt-24">
        <ContentRenderer :value="page" class="h-content" />
      </UPageBody>

      <template v-if="toc.length" #right>
        <UContentToc
          :links="toc"
          :title="page.body?.toc?.title || appConfig.app.toc?.title"
          :ui="{
            root: 'static mx-0 px-0 sm:mx-0 sm:px-0 lg:sticky',
            container: 'pt-2 sm:pt-2 lg:py-8',
            linkText: 'whitespace-normal',
          }"
        />
      </template>
    </UPage>
  </UContainer>
</template>
