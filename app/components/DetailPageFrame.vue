<script setup lang="ts">
import type { BreadcrumbItem, PageHeaderProps } from '@nuxt/ui'
import type { HArticleHeaderBody } from '#components'

type HeaderContextProps = InstanceType<typeof HArticleHeaderBody>['$props']

defineProps<{
  breadcrumbs?: BreadcrumbItem[]
  currentBreadcrumb?: BreadcrumbItem
  header?: PageHeaderProps
  headerId?: string
  compactHeadline?: boolean
  contextPage?: HeaderContextProps['page']
  contextCollection?: HeaderContextProps['collection']
  contextMobileOnly?: boolean
}>()
</script>

<template>
  <UContainer>
    <UPageHeader
      v-if="header"
      v-bind="header"
      :id="headerId"
      :tabindex="headerId ? -1 : undefined"
      :ui="{
        headline: ['all:flex flex-col items-start gap-y-8', compactHeadline && 'max-sm:mb-4 max-sm:gap-y-4'],
        links: 'hidden lg:flex',
      }"
    >
      <template v-if="currentBreadcrumb || $slots.headline" #headline>
        <HBreadcrumbs
          v-if="currentBreadcrumb"
          :items="[...(breadcrumbs ?? []), currentBreadcrumb]"
          aria-label="Brotkrümelnavigation"
        />
        <slot name="headline" />
      </template>
      <template v-if="$slots.actions" #links>
        <slot name="actions" />
      </template>
      <HArticleHeaderBody
        v-if="$slots.context"
        :page="contextPage"
        :collection="contextCollection"
        class="min-w-0 max-sm:gap-x-1"
        :class="{ 'lg:hidden': contextMobileOnly }"
      >
        <slot name="context" />
      </HArticleHeaderBody>
    </UPageHeader>

    <UPage>
      <UPageBody class="min-w-0 space-y-0 pb-20">
        <slot />
      </UPageBody>
      <template v-if="$slots.right" #right>
        <slot name="right" />
      </template>
    </UPage>

    <slot name="after" />
  </UContainer>
</template>
