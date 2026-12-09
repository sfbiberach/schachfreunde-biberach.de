<script setup lang="ts">
import type { BreadcrumbItem, PageHeaderProps } from '@nuxt/ui'
import type { HArticleHeaderBody } from '#components'

type HeaderContextProps = InstanceType<typeof HArticleHeaderBody>['$props']

const props = defineProps<{
  breadcrumbs?: BreadcrumbItem[]
  currentBreadcrumb?: BreadcrumbItem
  header?: PageHeaderProps
  headerId?: string
  compactHeadline?: boolean
  contextPage?: HeaderContextProps['page']
  contextCollection?: HeaderContextProps['collection']
  contextMobileOnly?: boolean
}>()

const parentBreadcrumb = computed(() => props.breadcrumbs?.at(-1))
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
          :items="breadcrumbs ?? []"
          :current="currentBreadcrumb"
          class="hidden lg:block"
        />
        <nav v-if="parentBreadcrumb?.to && currentBreadcrumb" aria-label="Brotkrümelnavigation" class="flex w-full min-w-0 items-center gap-1.5 text-sm font-medium text-muted lg:hidden">
          <ULink :to="parentBreadcrumb.to" class="shrink-0 hover:text-highlighted hover:underline">
            {{ parentBreadcrumb.label }}
          </ULink>
          <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" aria-hidden="true" />
          <span class="min-w-0 truncate" aria-current="page">{{ currentBreadcrumb.label }}</span>
        </nav>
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
      <div v-if="$slots['context-below']" class="mt-3">
        <slot name="context-below" />
      </div>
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
