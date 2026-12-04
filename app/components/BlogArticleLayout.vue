<script setup lang="ts">
import type { Collections } from '@nuxt/content'
import type { BreadcrumbItem } from '@nuxt/ui'

const props = defineProps<{ page: Collections['article'] }>()
const { config, has } = useVariant('article')
const hasHeader = has('header')
const hasBackButton = has('backButton')
const hasSeparator = has('separator')
const hasSurround = has('surround')
const hasToc = has('toc')
const appConfig = useAppConfig()
const reportLink = computed(() => {
  const url = new URL(`https://github.com/${appConfig.app.meta.github.repo}/issues/new`)
  url.searchParams.set('title', `Fehler im Beitrag: ${props.page.title}`)
  url.searchParams.set('body', new URL(props.page.path, appConfig.app.publicOrigin).href)
  return url.href
})
const header = computed(() => resolvePageHeader(props.page))

const breadcrumbsBase = computed(() => (config.value.breadcrumbs ?? []) as BreadcrumbItem[])

const currentBreadcrumb = computed<BreadcrumbItem>(() => ({
  label: props.page.title,
  to: props.page.path,
}))

const backLink = computed(() => {
  const lastBreadcrumb = breadcrumbsBase.value.at(-1)

  if (!lastBreadcrumb && !config.value?.backButton) {
    return null
  }

  return { ...(lastBreadcrumb ?? {}), ...config.value?.backButton }
})
</script>

<template>
  <UContainer>
    <UPageHeader
      v-if="hasHeader && header"
      v-bind="header"
      :ui="{
        headline: 'all:flex flex-col gap-y-8 items-start',
        wrapper: 'lg:flex-row',
      }"
    >
      <template #headline>
        <HBreadcrumbs
          :items="breadcrumbsBase"
          :current="currentBreadcrumb"
        />
        <slot name="metadata" />
      </template>
      <HArticleHeaderBody :page="page" collection="article">
        <slot name="header" />
      </HArticleHeaderBody>
    </UPageHeader>

    <UPage>
      <UPageBody class="space-y-0 pb-20">
        <slot />

        <footer v-if="hasBackButton || hasSeparator" class="mt-16 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-default pt-6">
          <HBackButton v-if="hasBackButton && backLink" v-bind="backLink" />
          <div v-if="hasSeparator" class="flex flex-wrap items-center gap-1 text-sm text-muted">
            <HSeparatorButtons
              :stem="page.stem" :extension="page.extension"
              :buttons="config.separator?.buttons?.filter(button => button.action === 'github-edit').map(button => ({ ...button, size: 'sm', class: 'px-1.5' }))"
            />
            <UButton :to="reportLink" target="_blank" label="Fehler melden" icon="i-ph-warning-circle" color="neutral" variant="link" size="sm" class="px-1.5" />
          </div>
        </footer>
      </UPageBody>

      <template #right>
        <HToc
          v-if="hasToc && page.toc !== false && page.body?.toc?.links?.length"
          :links="page?.body?.toc?.links"
          :title="page?.body?.toc?.title"
        />
      </template>
    </UPage>

    <BlogRelatedArticles v-if="hasSurround" :page="page" />
  </UContainer>
</template>
