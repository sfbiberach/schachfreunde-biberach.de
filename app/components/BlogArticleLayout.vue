<script setup lang="ts">
import type { Collections } from '@nuxt/content'
import type { BreadcrumbItem } from '@nuxt/ui'

const props = defineProps<{ page: Collections['article'] }>()
const { config, has } = useVariant('article')
const hasHeader = has('header')
const hasBackButton = has('backButton')
const hasCopyButton = has('copyButton')
const hasSeparator = has('separator')
const hasSurround = has('surround')
const hasToc = has('toc')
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
      <UPageBody>
        <slot />

        <div
          v-if="hasBackButton || hasCopyButton"
          class="all:flex items-center justify-between mt-12"
        >
          <HBackButton
            v-if="hasBackButton && backLink"
            v-bind="backLink"
          />
          <div class="all:flex justify-end items-center gap-1.5 ml-auto">
            <HCopyButton v-if="hasCopyButton" v-bind="config.copyButton" />
          </div>
        </div>

        <div v-if="hasSeparator" class="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-sm text-muted">
          <HSeparatorButtons
            :stem="page.stem"
            :extension="page.extension"
            :separator="config.separator?.separator"
            :buttons="config.separator?.buttons?.map(button => ({ ...button, size: 'sm', class: 'px-1.5' }))"
          />
        </div>
      </UPageBody>

      <template #right>
        <HToc
          v-if="hasToc && page.toc !== false && page.body?.toc?.links?.length"
          :links="page?.body?.toc?.links"
          :title="page?.body?.toc?.title"
        />
      </template>
    </UPage>

    <HSurround
      v-if="hasSurround"
      collection="article"
      class="mt-0 border-t border-default pt-8 pb-16"
      v-bind="config.surround"
      :query="config.query"
    />
  </UContainer>
</template>
