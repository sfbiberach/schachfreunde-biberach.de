<script setup lang="ts">
import type { Collections, PageCollectionItemBase } from '@nuxt/content'
import type { BreadcrumbItem, DropdownMenuItem, UserProps } from '@nuxt/ui'
import { articleReadingProgressKey, estimateArticleReadingMinutes } from '~/utils/articleReadingTime'

const props = withDefaults(defineProps<{
  page: PageCollectionItemBase & Partial<Pick<Collections['article'], 'readingMinutes' | 'seriesSeason' | 'toc'>> & { category?: string | null, date?: string | null }
  authors?: UserProps[]
  breadcrumbs?: BreadcrumbItem[]
  backLabel?: string
  eyebrow?: string
  dateLabel?: string
  tournamentLink?: string
  tournamentTitle?: string
  seriesItems?: DropdownMenuItem[]
  seriesDates?: { iso: string, short: string, full: string }[]
  editorialActions?: boolean
  linkOrigin?: string
  readable?: boolean
}>(), {
  editorialActions: true,
  readable: true,
})

const articleBody = useTemplateRef<HTMLElement>('articleBody')
const readingMinutes = computed(() => props.page.readingMinutes ?? estimateArticleReadingMinutes(props.page.body))
const { config } = useVariant('article')
const category = computed(() => props.readable ? props.page.category : undefined)
const categoryLink = computed(() => category.value && Object.hasOwn(config.value.categories ?? {}, category.value)
  ? { path: '/blog', query: { category: category.value } }
  : undefined)
const seriesSeason = computed(() => props.page.seriesSeason)
const fullDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'UTC' })
if (props.readable) {
  provide(articleReadingProgressKey, { target: articleBody, minutes: readingMinutes })
}
</script>

<template>
  <ArticleDetailLayout
    :page="page"
    collection="article"
    :copy-body="articleBody"
    :breadcrumbs="breadcrumbs"
    :back-label="backLabel"
    :editorial-actions="editorialActions"
    :link-origin="linkOrigin"
  >
    <div ref="articleBody" class="blog-reading-body min-w-0 wrap-anywhere [&_table]:wrap-normal [&_th]:whitespace-nowrap">
      <ContentRenderer :value="page" />
    </div>

    <template v-if="authors?.length" #authors>
      <UUser v-for="(author, index) in authors" :key="index" v-bind="withBlogAuthorAvatar(author)" />
    </template>
    <template v-if="$slots.context" #context-below>
      <slot name="context" />
    </template>
    <template #metadata>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted max-sm:flex-col max-sm:items-start">
        <div v-if="category || tournamentLink || eyebrow" class="flex min-w-0 max-w-full items-center gap-2 sm:contents">
          <span v-if="eyebrow">{{ eyebrow }}</span>
          <ULink
            v-if="categoryLink" :to="categoryLink"
            class="inline-flex items-center font-medium text-primary hover:text-highlighted hover:underline max-sm:min-h-11"
          >
            {{ category }}
          </ULink>
          <span v-else-if="category">{{ category }}</span>
          <div v-if="tournamentLink" class="flex min-w-0 max-w-full items-center">
            <span v-if="category" aria-hidden="true" class="me-2 shrink-0">·</span>
            <ULink
              :to="tournamentLink"
              class="inline-flex min-w-0 items-center font-medium max-sm:wrap-anywhere text-primary hover:text-highlighted hover:underline max-sm:min-h-11"
            >
              {{ tournamentTitle }}
            </ULink>
            <UDropdownMenu
              v-if="seriesItems?.length"
              :items="seriesItems"
              :content="{ align: 'end', sideOffset: 6, collisionPadding: 12 }"
              :ui="{
                content: 'w-[calc(100vw-1.5rem)] sm:w-80',
                item: 'min-h-11 items-center px-2.5',
                itemLabel: 'whitespace-normal wrap-break-word',
                itemDescription: 'text-xs text-muted',
                label: 'px-2.5',
                itemTrailing: 'shrink-0',
              }"
            >
              <UButton
                type="button"
                icon="i-lucide-chevron-down"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="seriesSeason ? `Berichte der Serie ${seriesSeason}` : 'Turnierberichte'"
                class="shrink-0 justify-center max-sm:min-h-11 max-sm:min-w-11"
              />

              <template #current-label>
                <span aria-current="page">{{ page.title }}</span>
              </template>
              <template #item-description="{ index }">
                <time v-if="seriesDates?.[index]" :datetime="seriesDates[index].iso">
                  <span aria-hidden="true">{{ seriesDates[index].short }}</span>
                  <span class="sr-only">{{ seriesDates[index].full }}</span>
                </time>
              </template>
              <template #current-description="{ index }">
                <time v-if="seriesDates?.[index]" :datetime="seriesDates[index].iso">
                  <span aria-hidden="true">{{ seriesDates[index].short }}</span>
                  <span class="sr-only">{{ seriesDates[index].full }}</span>
                </time>
              </template>
              <template #current-trailing>
                <UIcon name="i-lucide-check" class="size-4 shrink-0 text-primary" aria-hidden="true" />
              </template>
            </UDropdownMenu>
          </div>
        </div>
        <div class="flex items-center gap-2 sm:contents">
          <span v-if="page.date" class="inline-flex items-center gap-2">
            <span v-if="category || tournamentLink || eyebrow" aria-hidden="true" class="hidden sm:inline">·</span>
            <time :datetime="page.date">{{ dateLabel ?? fullDate.format(new Date(page.date)) }}</time>
          </span>
          <span v-if="readable" class="inline-flex items-center gap-2">
            <span v-if="category || tournamentLink || page.date" aria-hidden="true" :class="{ 'hidden sm:inline': !page.date }">·</span>
            <span>{{ readingMinutes }} Min. Lesezeit</span>
          </span>
        </div>
      </div>
    </template>
    <template v-if="$slots.related" #related>
      <slot name="related" />
    </template>
    <template v-if="readable" #reading-aside>
      <aside class="sticky top-(--ui-header-height) hidden self-start pt-4 xl:block" aria-label="Lesefortschritt">
        <BlogReadingProgress :target="articleBody" :reading-minutes="readingMinutes" />
      </aside>
    </template>
    <template v-if="readable" #reading-tools>
      <BlogReadingProgress
        :target="articleBody"
        :reading-minutes="readingMinutes"
        class="xl:hidden"
        standalone
      />
    </template>
  </ArticleDetailLayout>
</template>
