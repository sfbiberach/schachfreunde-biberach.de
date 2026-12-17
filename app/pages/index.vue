<script setup lang="ts">
import type { PageSectionProps } from '@nuxt/ui'
import type { LandingPulse } from '~~/shared/types/clubPulse'
import { useEventListener, useIntervalFn } from '@vueuse/core'

const weeklyFixturesEnabled = useAppConfig().staging
const calendar = useTemplateRef('calendar')
const pulseUrl = weeklyFixturesEnabled ? '/api/club-pulse?view=summary' : '/api/club-pulse'
if (weeklyFixturesEnabled) {
  useHead({ link: [{ rel: 'preload', as: 'fetch', href: pulseUrl, crossorigin: 'anonymous' }] })
}

// Start independently of the league. Direct agenda entries already need the full response.
const training = useFetch('/api/calendar-preview', {
  key: 'landing-training',
  method: 'POST',
  query: { view: 'training' },
  server: false,
  immediate: false,
  timeout: 5000,
  retry: 0,
  deep: false,
})

// Reuse the server timestamp through hydration, then follow the visitor's clock.
const landingNow = useState('landing-clock-now', () => Date.now())
const today = computed(() => getBerlinDateKey(new Date(landingNow.value)))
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
const sectionTitleClass = 'type-display text-3xl sm:text-4xl lg:text-5xl'
const recentArticleLimit = 7
const { data: currentContent } = await useAsyncData('landing-current-content', async () => {
  const [tournaments, articles, teams] = await Promise.all([
    queryCollection('tournament')
      .where('published', '=', true)
      .select('title', 'description', 'path', 'date', 'dateEnd')
      .all(),
    queryCollection('article')
      .where('published', '=', true)
      .order('date', 'DESC')
      .select('title', 'description', 'path', 'date', 'readingMinutes')
      .limit(recentArticleLimit + (page.value?.highlights?.length ?? 0) + 1)
      .all(),
    // Keep all published teams in directory order even if the live API fails.
    queryCollection('team')
      .where('published', '=', true)
      .order('teamOrder', 'ASC')
      .select('title', 'path')
      .all(),
  ])

  return {
    tournaments,
    articles,
    teams,
  }
})

const {
  data: pulseResponse,
  status: pulseStatus,
  refresh: refreshPulse,
} = await useFetch<LandingPulse>(pulseUrl, {
  key: 'club-pulse',
  deep: false,
  server: false,
  immediate: false,
  watch: false,
  retry: 0,
  cache: weeklyFixturesEnabled ? 'default' : 'no-store',
})

const pulse = useState<LandingPulse | null>('club-pulse-last-result', () => null)
watch(pulseResponse, (response) => {
  if (!response?.availableTeams) {
    return
  }

  pulse.value = response
}, { immediate: true })

const nextTournament = computed(() => currentContent.value?.tournaments
  .filter(tournament =>
    typeof tournament.date === 'string'
    && String(tournament.dateEnd || tournament.date) >= today.value,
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

const activeHighlights = computed(() => (page.value?.highlights || []).filter(highlight =>
  (!highlight.visibleFrom || highlight.visibleFrom <= today.value)
  && (!highlight.visibleUntil || highlight.visibleUntil >= today.value)
  && highlight.to !== tournamentHighlight.value?.path,
))

const recentArticles = computed(() => {
  const featuredPaths = new Set(activeHighlights.value.map(highlight => highlight.to))
  return (currentContent.value?.articles || [])
    .filter(article => article.path !== tournamentHighlight.value?.path && !featuredPaths.has(article.path))
    .slice(0, recentArticleLimit)
})

const pulseRefreshStarted = ref(false)
const pulseRefreshing = computed(() => !pulseRefreshStarted.value || pulseStatus.value === 'pending')
const pageScope = getCurrentScope()
function refreshTrainingClock() {
  landingNow.value = Date.now()
}

const { pause: pauseTrainingClock, resume: resumeTrainingClock } = useIntervalFn(refreshTrainingClock, 60_000, { immediate: false })

function updateTrainingClockVisibility() {
  if (document.visibilityState === 'visible') {
    refreshTrainingClock()
    resumeTrainingClock()
  }
  else {
    pauseTrainingClock()
  }
}

useEventListener('focus', refreshTrainingClock)
useEventListener(() => import.meta.client ? document : undefined, 'visibilitychange', updateTrainingClockVisibility)

const summaryProps = computed(() => ({
  week: pulseStatus.value !== 'error' && pulse.value && getBerlinDateKey(new Date(pulse.value.generatedAt)) === today.value
    ? pulse.value.week
    : undefined,
  pending: pulseRefreshing.value,
  now: landingNow.value,
  status: calendar.value?.agenda || training.status.value === 'idle' ? calendar.value?.status : training.status.value,
  calendar: calendar.value?.agenda ?? training.data.value ?? undefined,
}))

onMounted(() => {
  updateTrainingClockVisibility()
  if (weeklyFixturesEnabled) {
    pulseRefreshStarted.value = true
    void refreshPulse()
    return
  }
  onNuxtReady(() => {
    if (pageScope?.active) {
      const request = refreshPulse()
      pulseRefreshStarted.value = true
      void request
    }
  })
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

const articleTimeline = useTemplateRef<HTMLOListElement>('articleTimeline')
const {
  trackClass,
  directions: timelineDirections,
  updateDirections: updateTimelineDirections,
  scroll: scrollTimeline,
  revealLink: revealArticleLink,
} = useHorizontalTimeline(articleTimeline, recentArticles)

const mobileDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const upcomingTournamentDate = computed(() => {
  const tournament = tournamentHighlight.value
  if (!tournament) {
    return ''
  }

  const start = new Date(`${tournament.date}T12:00:00Z`)
  return tournament.dateEnd && tournament.dateEnd !== tournament.date
    ? mobileDateFormatter.formatRange(start, new Date(`${tournament.dateEnd}T12:00:00Z`))
    : mobileDateFormatter.format(start)
})

function scrollToTraining(event: MouseEvent) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
    return
  }
  const section = document.getElementById('training')
  if (!section) {
    return
  }
  event.preventDefault()
  section.focus({ preventScroll: true })
  section.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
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
    <UPageSection
      v-bind="heroProps"
      :as="{ title: 'h1' }"
      :ui="{
        ...heroProps?.ui,
        title: [heroProps?.ui?.title, 'type-display'].join(' '),
        container: [heroProps?.ui?.container, 'pt-8! sm:pt-12! lg:pt-24! pb-10! lg:pb-8!'].join(' '),
        headline: 'mb-7 lg:hidden',
      }"
      class="relative overflow-hidden"
    >
      <template v-if="!weeklyFixturesEnabled || tournamentHighlight" #headline>
        <UButton
          v-if="tournamentHighlight"
          id="mobile-tournament-highlight"
          :to="tournamentHighlight.path"
          :prefetch="false"
          color="primary"
          variant="soft"
          size="sm"
          trailing-icon="i-lucide-arrow-right"
          class="max-w-full rounded-full"
        >
          <span class="min-w-0 wrap-anywhere">{{ tournamentHighlight.title }} · {{ upcomingTournamentDate }}</span>
        </UButton>
      </template>
      <template #title>
        <span v-html="page.hero?.title" />
      </template>
      <template #description>
        <span v-html="page.hero?.description" />
      </template>

      <template #links>
        <UButton
          v-for="(link, index) in heroProps?.links"
          :key="index"
          size="lg"
          v-bind="link"
          :external="link.to === '#training' || link.external"
          @click="link.to === '#training' && scrollToTraining($event)"
        />
      </template>

      <ClubPulse
        :class="{ 'hidden lg:block': !weeklyFixturesEnabled }"
        :today="today"
        :pulse="pulse"
        :teams="currentContent?.teams ?? []"
        :tournament="tournamentHighlight"
        :refreshing="pulseRefreshing"
        :unavailable="pulseStatus === 'error'"
      >
        <template v-if="weeklyFixturesEnabled" #results>
          <ClubPulseSummary
            v-bind="summaryProps"
            :class="tournamentHighlight ? 'lg:mt-4' : 'mt-4'"
            @training="scrollToTraining"
          />
        </template>
      </ClubPulse>
      <Chessboard class="-z-10" />
      <template #bottom>
        <UContainer id="vereinsleben" class="pb-14 sm:pb-16 lg:pb-18">
          <ClubPulseResults
            v-if="!weeklyFixturesEnabled"
            layout="mobile"
            :teams="currentContent?.teams ?? []"
            :week="pulse?.week"
            :pending="pulseRefreshing"
            :unavailable="pulseStatus === 'error'"
            class="mb-8 lg:hidden"
          />
          <div v-if="activeHighlights.length" class="mb-8">
            <h2 class="type-section mb-3 text-xl font-semibold text-highlighted">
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
          <div class="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h2 class="type-section text-2xl font-semibold text-highlighted">
              Aktuelle Beiträge
            </h2>
            <UFieldGroup size="sm" role="group" aria-label="Aktuelle Beiträge durchblättern">
              <UButton
                type="button"
                aria-label="Vorherige Beiträge"
                aria-controls="recent-article-timeline"
                icon="i-lucide-chevron-left"
                color="neutral"
                variant="ghost"
                square
                :disabled="!timelineDirections.previous"
                @click="scrollTimeline(-1)"
              />
              <UButton
                type="button"
                aria-label="Nächste Beiträge"
                aria-controls="recent-article-timeline"
                icon="i-lucide-chevron-right"
                color="neutral"
                variant="ghost"
                square
                :disabled="!timelineDirections.next"
                @click="scrollTimeline(1)"
              />
            </UFieldGroup>
          </div>
          <ol id="recent-article-timeline" ref="articleTimeline" :class="trackClass" @scroll.passive="updateTimelineDirections">
            <li v-for="(article, index) in recentArticles" :key="article.path" class="flex w-[85%] min-w-0 shrink-0 snap-start flex-col sm:w-1/2 xl:w-1/4">
              <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
                <span class="absolute inset-x-0 border-t border-default" />
                <span class="relative size-2.5 rounded-full ring-4 ring-(--ui-bg)" :class="index === 0 ? 'bg-primary' : 'bg-accented'" />
              </div>
              <ULink
                :to="article.path" :aria-label="article.title" :prefetch="false"
                class="me-3 mt-3 block flex-1 rounded-lg p-3 hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                @focus="revealArticleLink"
              >
                <ArticlePreviewMeta :has-date="!!article.date" :reading-minutes="article.readingMinutes" class="text-sm">
                  <time :datetime="article.date">{{ formatContentDate(article.date) }}</time>
                </ArticlePreviewMeta>
                <h3 class="type-editorial mt-1 line-clamp-2 text-base font-semibold text-highlighted">
                  {{ article.title }}
                </h3>
                <p class="mt-1 line-clamp-2 text-sm text-muted">
                  {{ article.description }}
                </p>
              </ULink>
            </li>
            <li class="flex w-[85%] min-w-0 shrink-0 snap-start flex-col sm:w-1/2 xl:w-1/4">
              <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
                <span class="absolute inset-x-0 border-t border-default" />
                <span class="relative size-2.5 rounded-full bg-accented ring-4 ring-(--ui-bg)" />
              </div>
              <ULink
                to="/blog"
                aria-label="Zum Blog"
                :prefetch="false"
                class="me-3 mt-3 block flex-1 rounded-lg p-3 hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                @focus="revealArticleLink"
              >
                <span class="inline-flex text-sm text-muted">Vereinsblog</span>
                <h3 class="type-editorial mt-1 line-clamp-2 text-base font-semibold text-highlighted">
                  <span class="inline-flex items-center gap-2">
                    Zum Blog
                    <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                  </span>
                </h3>
                <p class="mt-1 line-clamp-2 text-sm text-muted">
                  Weitere Beiträge aus dem Vereinsleben lesen.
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
      title="Training und Termine"
      orientation="horizontal"
      aria-labelledby="home-training-title"
      tabindex="-1"
      class="training-section scroll-mt-24"
      :ui="{
        container: 'py-12 sm:py-16 lg:py-20 gap-10 sm:gap-12',
        title: sectionTitleClass,
      }"
    >
      <template #title>
        <span id="home-training-title">Training und Termine</span>
      </template>

      <template #description>
        <div class="type-functional space-y-8 text-base leading-6 text-muted">
          <TrainingTimes layout="compact" />
          <div>
            <h3 class="mb-2 text-xl font-semibold text-highlighted">
              Adresse
            </h3>
            <HSnippet path="/snippets/spiellokal" :prose="false" />
          </div>
        </div>
      </template>

      <HomeCalendarPreview ref="calendar" :today="today" :now="landingNow" @deferred="weeklyFixturesEnabled && training.execute()" />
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
        description="Du hast Fragen zum Verein oder möchtest mitspielen? Melde dich bei uns."
        orientation="horizontal"
        variant="naked"
        class="rounded-none overflow-visible"
        :ui="{
          container: 'px-0 py-0 sm:px-0 sm:py-0 lg:px-0 lg:py-0 gap-10 sm:gap-12 lg:gap-16',
          title: sectionTitleClass,
        }"
        :links="[
          {
            label: 'Kontakt aufnehmen',
            to: '/kontakt',
            icon: 'i-ph-chat-circle-dots-duotone',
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
          class="w-full rounded-xl object-cover shadow-lg ring-1 ring-default saturate-[.82] contrast-[1.02]"
        />
      </UPageCTA>
    </UPageSection>
  </NuxtLayout>
</template>

<style scoped>
.training-section {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 40%, var(--ui-bg));
  background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22192%22%20height%3D%22192%22%20viewBox%3D%220%200%20192%20192%22%3E%3Cfilter%20id%3D%22grain%22%20x%3D%220%25%22%20y%3D%220%25%22%20width%3D%22100%25%22%20height%3D%22100%25%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeTurbulence%20type%3D%22fractalNoise%22%20baseFrequency%3D%22.8%22%20numOctaves%3D%223%22%20seed%3D%2212%22%20stitchTiles%3D%22stitch%22%2F%3E%3CfeColorMatrix%20type%3D%22matrix%22%20values%3D%221%200%200%200%200%201%200%200%200%200%201%200%200%200%200%200%200%200%200%20.13%22%2F%3E%3C%2Ffilter%3E%3Cpath%20fill%3D%22%23fff%22%20filter%3D%22url(%23grain)%22%20d%3D%22M0%200h192v192H0z%22%2F%3E%3C%2Fsvg%3E");
  background-blend-mode: soft-light;
}
</style>
