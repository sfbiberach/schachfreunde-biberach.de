<script setup lang="ts">
import type { Collections } from '@nuxt/content'
import type { BreadcrumbItem, ButtonProps, DropdownMenuItem } from '@nuxt/ui'

type DetailCollection = 'article' | 'team' | 'tournament'
const props = defineProps<{ page: Collections[DetailCollection], collection: DetailCollection, copyBody: HTMLElement | null }>()
const { config, has } = useVariant(toRef(props, 'collection'))
const hasHeader = has('header')
const hasBackButton = has('backButton')
const hasSeparator = has('separator')
const hasSurround = has('surround')
const hasToc = has('toc')
const isBlog = computed(() => props.collection === 'article')
const showToc = computed(() => hasToc.value && props.page.toc !== false && !!props.page.body?.toc?.links?.length)
const appConfig = useAppConfig()
const canonicalUrl = computed(() => new URL(props.page.path, appConfig.app.publicOrigin).href)
const markdown = computed(() => 'markdownSource' in props.page && typeof props.page.markdownSource === 'string' ? props.page.markdownSource : undefined)
const reportLink = computed(() => {
  const url = new URL(`https://github.com/${appConfig.app.meta.github.repo}/issues/new`)
  url.searchParams.set('title', `Fehler im Beitrag: ${props.page.title}`)
  url.searchParams.set('body', new URL(props.page.path, appConfig.app.publicOrigin).href)
  return url.href
})
const mobileActions = computed<DropdownMenuItem[]>(() => {
  if (!hasSeparator.value) {
    return []
  }
  const { repo, branch, dir } = appConfig.app.meta.github
  const issueUrl = repo ? `https://github.com/${repo}/issues/new` : undefined
  const editUrl = repo && props.page.stem
    ? `https://github.com/${repo}/edit/${branch}/${dir}/${props.page.stem}.${props.page.extension || 'md'}`
    : undefined
  const items = (config.value.separator?.buttons ?? []).flatMap(({ action, label, icon, target }) => {
    if (!label || (isBlog.value && action !== 'github-edit')) {
      return []
    }
    const destination = action === 'github-edit' ? editUrl : action === 'report-github-issue' ? issueUrl : undefined
    return destination ? [{ label, icon, to: destination, target }] : []
  })
  if (isBlog.value) {
    items.push({ label: 'Fehler melden', icon: 'i-ph-warning-circle', to: reportLink.value, target: '_blank' })
  }
  return items
})
// The content schema widens the Nuxt UI button enums in generated collection types.
const contentLinks = computed(() => 'links' in props.page ? props.page.links as ButtonProps[] | undefined : undefined)
const header = computed(() => resolvePageHeader(props.page))
const secondaryLinks = computed(() => {
  if (isBlog.value) {
    return header.value?.links ?? []
  }

  return [...header.value?.links ?? [], ...contentLinks.value ?? []].map(link => ({
    ...link,
    size: link.size ?? 'sm',
    ...(link.color === 'primary'
      ? {}
      : { color: 'neutral' as const, variant: 'soft' as const }),
  }))
})
const headerBody = computed(() => ({
  ...props.page,
  ...(isBlog.value ? { authors: undefined } : {}),
  links: isBlog.value ? contentLinks.value : undefined,
}))
const hasLinks = has('links')
const showHeaderBody = computed(() => !!(
  secondaryLinks.value.length
  || (hasLinks.value && headerBody.value.links?.length)
))

const breadcrumbsBase = computed(() => (config.value.breadcrumbs ?? []) as BreadcrumbItem[])
const parentBreadcrumb = computed(() => breadcrumbsBase.value.at(-1))
const mobileParentLabels = {
  article: 'Zum Blog',
  team: 'Zu den Mannschaften',
  tournament: 'Zu den Turnieren',
} satisfies Record<DetailCollection, string>

const currentBreadcrumb = computed<BreadcrumbItem>(() => ({
  label: props.page.title,
  to: props.page.path,
}))

const backLink = computed(() => {
  const lastBreadcrumb = parentBreadcrumb.value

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
        headline: ['all:flex flex-col gap-y-8 items-start', isBlog && 'max-sm:mb-4 max-sm:gap-y-4'].filter(Boolean).join(' '),
        wrapper: 'lg:flex-row',
      }"
    >
      <template #headline>
        <HBreadcrumbs
          :items="breadcrumbsBase"
          :current="currentBreadcrumb"
          class="hidden sm:block"
        />
        <nav v-if="parentBreadcrumb?.to" aria-label="Zur Übersicht" class="sm:hidden">
          <ULink
            :to="parentBreadcrumb.to"
            class="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted hover:text-highlighted hover:underline"
          >
            <UIcon name="i-lucide-chevron-left" class="size-4" aria-hidden="true" />
            {{ mobileParentLabels[collection] }}
          </ULink>
        </nav>
        <slot name="metadata">
          <HArticleHeadlineMeta :page="page" :collection="collection" />
        </slot>
      </template>
      <template #links>
        <DetailCopyActions :body="copyBody" :title="page.title" :description="page.description" :url="canonicalUrl" :markdown="markdown" :article="isBlog" />
      </template>
      <HArticleHeaderBody v-if="showHeaderBody || $slots.authors" :page="headerBody" :collection="collection">
        <slot name="authors" />
        <UButton v-for="(link, index) in secondaryLinks" :key="index" color="neutral" variant="outline" v-bind="link" />
      </HArticleHeaderBody>
    </UPageHeader>

    <UPage>
      <UPageBody class="space-y-0 pb-20">
        <slot />

        <footer v-if="hasBackButton || hasSeparator" class="mt-16 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-default pt-6 max-sm:flex-col max-sm:items-start">
          <HBackButton v-if="hasBackButton && backLink" v-bind="backLink" />
          <div v-if="hasSeparator" class="hidden flex-wrap items-center gap-1 text-sm text-muted sm:flex">
            <HSeparatorButtons
              :stem="page.stem" :extension="page.extension"
              :buttons="config.separator?.buttons?.filter(button => hasSeparator && (!isBlog || button.action === 'github-edit')).map(button => ({ ...button, size: 'sm', class: 'px-1.5' }))"
            />
            <UButton v-if="isBlog && hasSeparator" :to="reportLink" target="_blank" label="Fehler melden" icon="i-ph-warning-circle" color="neutral" variant="link" size="sm" class="px-1.5" />
          </div>
          <div v-if="mobileActions.length" class="flex flex-wrap items-center gap-2 sm:hidden">
            <UDropdownMenu :items="mobileActions" :content="{ align: 'start' }">
              <UButton
                type="button"
                label="Weitere Aktionen"
                color="neutral"
                variant="ghost"
                size="sm"
                trailing-icon="i-lucide-chevron-down"
                class="min-h-9"
              />
            </UDropdownMenu>
          </div>
        </footer>
      </UPageBody>

      <template v-if="isBlog || showToc" #right>
        <HToc
          v-if="showToc"
          :links="page?.body?.toc?.links"
          :title="page?.body?.toc?.title"
        />
      </template>
    </UPage>

    <slot name="related" />

    <HSurround
      v-if="!isBlog && hasSurround"
      :collection="collection"
      v-bind="config.surround"
      :query="config.query"
      class="mt-0! border-t border-default pt-12 pb-24"
    />
  </UContainer>
</template>
