<script setup lang="ts">
import type { PageSectionProps } from '@nuxt/ui'
import type { ClubPulseResponse } from '~~/shared/types/clubPulse'
import type { TrainingSchedule } from '~~/shared/types/training'

const today = getBerlinDateKey()
const contentDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const { data: page } = await useAsyncData('landing', () => queryCollection('landing').path('/').first())
// Nuxt Content's inherited component schema is structurally compatible, but its
// generated nested component props are deliberately broader than Nuxt UI's types.
const heroProps = computed(() => page.value?.hero as PageSectionProps | undefined)
const { data: currentContent } = await useAsyncData('landing-current-content', async () => {
  const [tournaments, articles] = await Promise.all([
    queryCollection('tournament')
      .where('published', '=', true)
      .select('title', 'description', 'path', 'date', 'dateEnd')
      .all(),
    queryCollection('article')
      .where('published', '=', true)
      .order('date', 'DESC')
      .select('title', 'description', 'path', 'date', 'category')
      .limit(8)
      .all(),
  ])

  return {
    tournaments,
    articles,
  }
})

const {
  data: pulse,
  status: pulseStatus,
  refresh: refreshPulse,
} = await useFetch<ClubPulseResponse>('/api/club-pulse', {
  key: 'club-pulse',
  deep: false,
})

const nextTournament = computed(() => currentContent.value?.tournaments
  .filter(tournament =>
    typeof tournament.date === 'string'
    && String(tournament.dateEnd || tournament.date) >= today,
  )
  .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0])

const tournamentHighlight = computed(() => {
  const tournament = nextTournament.value
  if (!tournament || typeof tournament.date !== 'string') {
    return null
  }

  return {
    title: tournament.title,
    description: tournament.description,
    date: tournament.date,
    dateEnd: typeof tournament.dateEnd === 'string' ? tournament.dateEnd : undefined,
    path: tournament.path,
  }
})

const nextTraining = computed(() => page.value?.training
  ? getNextTraining(page.value.training as TrainingSchedule)
  : null)

const activeHighlights = computed(() => (page.value?.highlights || []).filter(highlight =>
  (!highlight.visibleFrom || highlight.visibleFrom <= today)
  && (!highlight.visibleUntil || highlight.visibleUntil >= today)
  && highlight.to !== tournamentHighlight.value?.path,
))

const recentArticles = computed(() => {
  const featuredPaths = new Set(activeHighlights.value.map(highlight => highlight.to))
  return (currentContent.value?.articles || [])
    .filter(article => article.path !== tournamentHighlight.value?.path && !featuredPaths.has(article.path))
    .slice(0, 4)
})

const pulseRefreshing = computed(() => pulseStatus.value === 'pending')

const calendarBase = 'https://calendar.google.com/calendar/embed?src=sf.hnbiberach%40gmail.com&mode=AGENDA&showTitle=0&showDate=0&showNav=0&showPrint=0&showTabs=0&showCalendars=0'
const calendarBuster = ref('')
const calendarSrc = computed(() => calendarBuster.value
  ? `${calendarBase}&cachebust=${encodeURIComponent(calendarBuster.value)}`
  : calendarBase)

onMounted(() => {
  calendarBuster.value = new Date().toISOString()
  void refreshPulse()
})

useSeoMeta({
  title: page.value?.title,
  description: page.value?.description,
  ogTitle: page.value?.title,
  ogDescription: page.value?.description,
})
useSiteOgImage(page, { kind: 'landing' })

definePageMeta({
  heroBackground: 'opacity-60',
})

function revealArticleLink(event: FocusEvent) {
  const link = event.currentTarget
  if (link instanceof HTMLElement && link.matches(':focus-visible')) {
    link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

function formatContentDate(date?: string | Date) {
  if (!date) {
    return ''
  }
  const value = date instanceof Date ? date : new Date(`${date}T12:00:00Z`)

  return contentDateFormatter.format(value)
}
</script>

<template>
  <NuxtLayout v-if="page">
    <UPageSection v-bind="heroProps" :ui="{ ...heroProps?.ui, container: [heroProps?.ui?.container, 'pb-6! lg:pb-8!'].join(' ') }" class="relative overflow-hidden">
      <template #title>
        <span v-html="page.hero?.title" />
      </template>
      <template #description>
        <span v-html="page.hero?.description" />
      </template>

      <ClubPulse
        :pulse="pulse"
        :tournament="tournamentHighlight"
        :training="nextTraining"
        :refreshing="pulseRefreshing"
      />
      <Chessboard class="-z-10" />
      <template #bottom>
        <UContainer id="vereinsleben" as="section" aria-label="Aktuelle Beiträge" class="pb-14 sm:pb-16 lg:pb-18">
          <div v-if="activeHighlights.length" class="mb-8">
            <h2 class="mb-3 text-xl font-semibold text-highlighted">
              Im Fokus
            </h2>
            <div v-for="highlight in activeHighlights" :key="highlight.to" class="mb-2">
              <ULink :to="highlight.to" class="inline-flex items-center gap-2 font-medium">
                <UIcon :name="highlight.icon" aria-hidden="true" />
                {{ highlight.title }}
              </ULink>
              <p class="text-sm text-muted">
                {{ highlight.description }}
              </p>
            </div>
          </div>
          <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-2xl font-semibold text-highlighted">
              Aktuelle Beiträge
            </h2>
            <UButton to="/blog" label="Alle Beiträge" color="neutral" variant="link" class="px-0" />
          </div>
          <ol class="relative flex overflow-x-auto xl:grid xl:grid-cols-4 xl:overflow-visible xl:before:absolute xl:before:inset-x-0 xl:before:top-[3px] xl:before:border-t xl:before:border-accented">
            <li v-for="article in recentArticles" :key="article.path" class="relative min-w-0 pt-4 pe-5 max-xl:w-[min(85%,24rem)] max-xl:shrink-0 max-xl:before:absolute max-xl:before:inset-x-0 max-xl:before:top-[3px] max-xl:before:border-t max-xl:before:border-accented xl:last:pe-0">
              <span aria-hidden="true" class="absolute start-0 top-0 size-2 rounded-full bg-accented" />
              <ULink
                :to="article.path" :aria-label="article.title"
                class="block -my-2 rounded-md py-2 pe-2 hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-2 focus-visible:outline-primary max-xl:focus-visible:-outline-offset-2 xl:-mx-2 xl:px-2"
                @focus="revealArticleLink"
              >
                <time v-if="article.date" :datetime="article.date" class="text-sm text-muted">{{ formatContentDate(article.date) }}</time>
                <h3 class="mt-1 line-clamp-2 text-base font-semibold text-highlighted xl:min-h-12">
                  {{ article.title }}
                </h3>
                <p class="mt-1 line-clamp-2 text-sm text-muted">
                  {{ article.description }}
                </p>
              </ULink>
            </li>
          </ol>
        </UContainer>
      </template>
    </UPageSection>

    <USeparator />

    <UPageSection
      id="training"
      title="Training & Termine"
      orientation="horizontal"
      class="training-section"
      :ui="{
        container: 'py-16 sm:py-20 lg:py-24 gap-10 sm:gap-12',
      }"
    >
      <template #description>
        <div class="prose prose-primary dark:prose-invert text-lg">
          <HSnippet path="/snippets/training" />
        </div>
      </template>

      <iframe
        title="Vereinskalender der Schachfreunde Heilbronn-Biberach"
        class="min-h-112 w-full rounded-xl border-0 bg-transparent"
        scrolling="yes"
        loading="lazy"
        :src="calendarSrc"
      />
    </UPageSection>

    <USeparator />

    <UPageSection
      class="cta-section border-y border-default"
      :ui="{
        container: 'relative z-10 py-16 sm:py-20 lg:py-24',
      }"
    >
      <template #top>
        <LazyCtaBackdrop :hydrate-on-visible="{ rootMargin: '240px' }" />
      </template>

      <UPageCTA
        title="Lust auf eine Partie?"
        description="Schau freitags unverbindlich vorbei oder melde dich bei uns. Wir helfen dir, die passende Trainingsgruppe oder Ansprechperson zu finden."
        orientation="horizontal"
        variant="naked"
        class="rounded-none overflow-visible"
        :ui="{
          container: 'px-0 py-0 sm:px-0 sm:py-0 lg:px-0 lg:py-0 gap-10 sm:gap-12 lg:gap-16',
          title: 'text-3xl sm:text-4xl lg:text-5xl',
        }"
        :links="[
          {
            label: 'Kontakt aufnehmen',
            to: '/kontakt',
            icon: 'i-ph-chat-circle-dots-duotone',
          },
          {
            label: 'Verein kennenlernen',
            to: '/blog',
            color: 'neutral',
            variant: 'outline',
            trailingIcon: 'i-ph-arrow-right',
          },
        ]"
      >
        <NuxtImg
          src="/assets/home/contact-us.jpg"
          alt="Zwei Vereinsmitglieder bei einer Schachpartie."
          width="1200"
          height="800"
          sizes="100vw lg:45vw"
          loading="lazy"
          class="w-full rounded-xl object-cover shadow-2xl ring-1 ring-white/15"
        />
      </UPageCTA>
    </UPageSection>
  </NuxtLayout>
</template>

<style scoped>
.cta-section {
  background-color: var(--ui-bg-elevated);
}

.training-section {
  background-color: color-mix(in oklab, var(--ui-primary) 4%, var(--ui-bg));
}

:global(.dark .training-section) {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 35%, var(--ui-bg));
}
</style>
