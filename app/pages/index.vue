<script setup lang="ts">
import type { PageSectionProps } from '@nuxt/ui'
import type { ClubPulseResponse } from '~~/shared/types/clubPulse'
import type { TrainingSchedule } from '~~/shared/types/training'
import { useEventListener, useIntervalFn } from '@vueuse/core'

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
const { data: currentContent } = await useAsyncData('landing-current-content', async () => {
  const [tournaments, articles] = await Promise.all([
    queryCollection('tournament')
      .where('published', '=', true)
      .select('title', 'description', 'path', 'date', 'dateEnd')
      .all(),
    queryCollection('article')
      .where('published', '=', true)
      .order('date', 'DESC')
      .select('title', 'description', 'path', 'date', 'readingMinutes')
      .limit(8)
      .all(),
  ])

  return {
    tournaments,
    articles,
  }
})

const {
  data: pulseResponse,
  status: pulseStatus,
  refresh: refreshPulse,
} = await useFetch<ClubPulseResponse>('/api/club-pulse', {
  key: 'club-pulse',
  deep: false,
  server: false,
  immediate: false,
  watch: false,
  retry: 0,
  cache: 'no-store',
})

const pulse = useState<ClubPulseResponse | null>('club-pulse-last-result', () => null)
watch(pulseResponse, (response) => {
  if (!response?.availableTeams) {
    return
  }

  const previousResults = pulse.value?.recentMatches ?? []
  const previousResult = previousResults[0]
  const latestResult = response.recentMatches[0]
  const isPartial = response.availableTeams < response.configuredTeams
  pulse.value = {
    ...response,
    recentMatches: isPartial && previousResult && (!latestResult || latestResult.match.date < previousResult.match.date)
      ? previousResults
      : response.recentMatches,
  }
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

const nextTraining = computed(() => page.value?.training
  ? getNextTraining(page.value.training as TrainingSchedule, new Date(landingNow.value))
  : null)

const activeHighlights = computed(() => (page.value?.highlights || []).filter(highlight =>
  (!highlight.visibleFrom || highlight.visibleFrom <= today.value)
  && (!highlight.visibleUntil || highlight.visibleUntil >= today.value)
  && highlight.to !== tournamentHighlight.value?.path,
))

const recentArticles = computed(() => {
  const featuredPaths = new Set(activeHighlights.value.map(highlight => highlight.to))
  return (currentContent.value?.articles || [])
    .filter(article => article.path !== tournamentHighlight.value?.path && !featuredPaths.has(article.path))
})

const mobileRecentMatch = computed(() => pulse.value?.recentMatches[0])
const mobileRecentScore = computed(() => splitLeagueScore(mobileRecentMatch.value?.match.result))
const pulseRefreshStarted = ref(false)
const pulseRefreshing = computed(() => !pulseRefreshStarted.value || pulseStatus.value === 'pending')
const pulseConfirmedEmpty = computed(() => pulseStatus.value === 'success'
  && !!pulseResponse.value?.availableTeams
  && pulseResponse.value.availableTeams === pulseResponse.value.configuredTeams
  && !pulseResponse.value.recentMatches.length)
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

onMounted(() => {
  updateTrainingClockVisibility()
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
const mobileTrainingDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

const compactTrainingDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
})

function formatTrainingHour(time: string) {
  return time.replace(/:00$/, '')
}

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

interface MobilePulseItem {
  id: 'tournament' | 'training' | 'result'
  to: string
  label: string
  compactLabel?: string
  score?: string
  away?: string
}

const mobilePulseItems = computed(() => {
  const items: MobilePulseItem[] = []
  const tournament = tournamentHighlight.value
  const training = nextTraining.value
  const match = mobileRecentMatch.value
  const score = mobileRecentScore.value
  if (tournament) {
    items.push({ id: 'tournament', to: tournament.path, label: `${tournament.title} · ${upcomingTournamentDate.value}` })
  }
  items.push({
    id: 'training',
    to: '#training',
    label: training
      ? `Training · ${mobileTrainingDateFormatter.format(new Date(`${training.date}T12:00:00Z`))} · ${formatTrainingHour(training.youthTime)}/${formatTrainingHour(training.adultTime)} Uhr`
      : 'Trainingszeiten',
    compactLabel: training
      ? `Training · ${compactTrainingDateFormatter.format(new Date(`${training.date}T12:00:00Z`)).replace(',', '')} · ${formatTrainingHour(training.youthTime)}/${formatTrainingHour(training.adultTime)}`
      : undefined,
  })
  if (match && score) {
    items.push({
      id: 'result',
      to: match.team.path,
      label: match.match.home,
      score: `${score.home.replace(/,0$/, '')}:${score.away.replace(/,0$/, '')}`,
      away: match.match.away,
    })
  }
  return items
})
const mobilePulseItem = computed(() => mobilePulseItems.value[0]!)
const mobilePulseDetails = computed(() => mobilePulseItems.value.slice(1))
const mobilePulseBadge = useTemplateRef<HTMLElement>('mobilePulseBadge')
const mobilePulsePopoverContent = {
  'align': 'start',
  'side': 'bottom',
  'sideOffset': 4,
  'collisionPadding': 16,
  'aria-label': 'Weitere Vereinshinweise',
} as const

// Keep the comparison switch on staging only; the prerendered homepage stays canonical.
const route = useRoute()
const { staging } = useAppConfig()
const pulsePreviewReady = ref(false)
const showPulseIcons = computed(() => staging && pulsePreviewReady.value && route.query['club-pulse'] === 'icons')
const iconPulseId = ref<MobilePulseItem['id']>()
const pulseIconInfo = {
  tournament: { icon: 'i-lucide-calendar-days', label: 'Turnier' },
  training: { icon: 'i-lucide-clock-3', label: 'Training' },
  result: { icon: 'i-lucide-chart-no-axes-column', label: 'Spielergebnis' },
}

onMounted(() => {
  pulsePreviewReady.value = true
})

async function selectPulseIcon(id: MobilePulseItem['id'], event: MouseEvent) {
  iconPulseId.value = id
  if (event.detail === 0) {
    await nextTick()
    document.querySelector<HTMLElement>('#mobile-club-pulse-icons [data-active-pulse]')?.focus()
  }
}

function scrollToTraining() {
  const section = document.getElementById('training')
  if (!section) {
    return
  }
  section.focus({ preventScroll: true })
  section.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}

function selectPulseDetail(item: MobilePulseItem, close: () => void) {
  close()
  if (item.id === 'training') {
    scrollToTraining()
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
    <UPageSection
      v-bind="heroProps"
      :ui="{
        ...heroProps?.ui,
        title: [heroProps?.ui?.title, 'type-display'].join(' '),
        container: [heroProps?.ui?.container, 'pt-8! sm:pt-12! lg:pt-24! pb-10! lg:pb-8!'].join(' '),
        headline: 'mb-7 lg:hidden',
      }"
      class="relative overflow-hidden"
    >
      <template #headline>
        <TransitionGroup
          v-if="showPulseIcons"
          id="mobile-club-pulse-icons"
          tag="ul"
          name="pulse-icon"
          aria-label="Club-Pulse"
          class="inline-flex min-h-11 max-w-full items-center sm:gap-0.5"
        >
          <li
            v-for="item in mobilePulseItems"
            :key="item.id"
            class="min-w-0"
            :class="{ 'shrink-0': item.id !== (iconPulseId ?? mobilePulseItem.id) }"
          >
            <div v-if="item.id === (iconPulseId ?? mobilePulseItem.id)" class="min-w-0">
              <UButton
                :to="item.id === 'training' ? undefined : item.to"
                :prefetch="false"
                data-active-pulse
                :aria-label="[item.label, item.score, item.away].filter(Boolean).join(' ')"
                :icon="pulseIconInfo[item.id].icon"
                color="primary"
                variant="soft"
                size="xs"
                class="min-h-7 max-w-full rounded-full px-2 no-underline hover:no-underline"
                :ui="{ leadingIcon: 'size-4' }"
                @click="item.id === 'training' && scrollToTraining()"
              >
                <span class="min-w-0 truncate" :class="{ 'pulse-icon-reveal': iconPulseId }">{{ item.compactLabel ?? item.label }}</span>
                <template v-if="item.score">
                  <span class="shrink-0 font-semibold tabular-nums">{{ item.score }}</span>
                  <span class="min-w-0 truncate">{{ item.away }}</span>
                </template>
              </UButton>
            </div>
            <UButton
              v-else
              type="button"
              :aria-label="`${pulseIconInfo[item.id].label} anzeigen`"
              :title="`${pulseIconInfo[item.id].label} anzeigen`"
              :icon="pulseIconInfo[item.id].icon"
              color="neutral"
              variant="link"
              size="xs"
              square
              class="min-h-11 min-w-11 justify-center rounded-full"
              :ui="{ leadingIcon: 'size-4' }"
              @click="selectPulseIcon(item.id, $event)"
            />
          </li>
        </TransitionGroup>
        <div
          v-else
          id="mobile-club-pulse"
          ref="mobilePulseBadge"
          role="group"
          aria-label="Club-Pulse"
          class="inline-flex min-h-11 max-w-full items-center gap-1"
        >
          <UButton
            :to="mobilePulseItem.id === 'training' ? undefined : mobilePulseItem.to"
            :prefetch="false"
            color="primary"
            variant="soft"
            size="xs"
            trailing-icon="i-lucide-arrow-right"
            class="min-h-7 min-w-0 rounded-full px-2.5 no-underline hover:no-underline"
            @click="mobilePulseItem.id === 'training' && scrollToTraining()"
          >
            <span class="min-w-0 truncate">{{ mobilePulseItem.label }}</span>
          </UButton>
          <UPopover
            v-if="mobilePulseDetails.length"
            :reference="mobilePulseBadge ?? undefined"
            :content="mobilePulsePopoverContent"
            :ui="{ content: 'w-max max-w-[calc(100vw-2rem)] rounded-lg p-1.5' }"
          >
            <template #default="{ open }">
              <UButton
                type="button"
                aria-label="Weitere Vereinshinweise"
                title="Weitere Vereinshinweise"
                icon="i-lucide-chevron-down"
                color="neutral"
                variant="ghost"
                size="xs"
                square
                class="min-h-11 min-w-11 shrink-0 justify-center rounded-full"
                :ui="{ leadingIcon: open ? 'rotate-180' : '' }"
              />
            </template>
            <template #content="{ close }">
              <ul class="grid sm:grid-flow-col sm:auto-cols-auto sm:gap-1">
                <li v-for="item in mobilePulseDetails" :key="item.id" class="min-w-0">
                  <UButton
                    :to="item.id === 'training' ? undefined : item.to"
                    :prefetch="false"
                    :icon="item.id === 'training' ? 'i-lucide-clock-3' : 'i-lucide-chart-no-axes-column'"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    class="min-h-11 w-full justify-start gap-2 text-start no-underline hover:no-underline"
                    :ui="{ leadingIcon: 'text-primary' }"
                    @click="selectPulseDetail(item, close)"
                  >
                    <span class="min-w-0 wrap-anywhere">
                      <span v-if="item.id === 'result'" class="sr-only">Spielergebnis: </span>
                      {{ item.label }}
                      <template v-if="item.score">
                        <span class="mx-0.5 font-semibold whitespace-nowrap tabular-nums">{{ item.score }}</span>
                        {{ item.away }}
                      </template>
                    </span>
                  </UButton>
                </li>
              </ul>
            </template>
          </UPopover>
        </div>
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
          :to="link.to === '#training' ? undefined : link.to"
          @click="link.to === '#training' && scrollToTraining()"
        />
      </template>

      <ClubPulse
        class="hidden lg:block"
        :today="today"
        :pulse="pulse"
        :tournament="tournamentHighlight"
        :training="nextTraining"
        :refreshing="pulseRefreshing"
        :pending="pulseStatus === 'pending'"
        :confirmed-empty="pulseConfirmedEmpty"
      />
      <Chessboard class="-z-10" />
      <template #bottom>
        <UContainer id="vereinsleben" as="section" aria-label="Aktuelle Beiträge" class="pb-14 sm:pb-16 lg:pb-18">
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
          <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="type-section text-2xl font-semibold text-highlighted">
              Aktuelle Beiträge
            </h2>
            <div class="ms-auto flex shrink-0 items-center gap-3">
              <UButton to="/blog" label="Zum Blog" color="neutral" variant="ghost" size="sm" :prefetch="false" />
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
          </div>
          <ol id="recent-article-timeline" ref="articleTimeline" :class="trackClass" @scroll.passive="updateTimelineDirections">
            <li v-for="(article, index) in recentArticles" :key="article.path" class="w-[85%] min-w-0 shrink-0 snap-start sm:w-1/2 xl:w-1/4">
              <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
                <span class="absolute inset-x-0 border-t border-default" />
                <span class="relative size-2.5 rounded-full ring-4 ring-(--ui-bg)" :class="index === 0 ? 'bg-primary' : 'bg-accented'" />
              </div>
              <ULink
                :to="article.path" :aria-label="article.title" :prefetch="false"
                class="me-3 mt-3 block rounded-lg p-3 hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                @focus="revealArticleLink"
              >
                <ArticlePreviewMeta :has-date="!!article.date" :reading-minutes="article.readingMinutes" class="text-sm">
                  <time :datetime="article.date">{{ formatContentDate(article.date) }}</time>
                </ArticlePreviewMeta>
                <h3 class="type-editorial mt-1 line-clamp-2 text-base font-semibold text-highlighted xl:min-h-12">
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
        <a
          id="home-training-title"
          href="#training"
          class="group relative inline-block rounded-sm outline-primary/25 no-underline hover:no-underline focus-visible:outline-3"
        >
          <span class="absolute start-0 top-1/2 hidden -translate-x-8 -translate-y-1/2 rounded-md bg-elevated p-1 text-primary opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 lg:flex">
            <UIcon name="i-lucide-hash" class="size-4" aria-hidden="true" />
          </span>
          Training und Termine
        </a>
      </template>

      <template #description>
        <div class="type-functional space-y-8 text-lg leading-relaxed text-muted">
          <div>
            <h3 class="mb-2 text-xl font-semibold text-highlighted">
              Wöchentliches Training
            </h3>
            <TrainingTimes layout="rows" />
          </div>
          <div>
            <h3 class="mb-2 text-xl font-semibold text-highlighted">
              Adresse
            </h3>
            <HSnippet path="/snippets/spiellokal" :prose="false" />
          </div>
        </div>
      </template>

      <HomeCalendarPreview :today="today" />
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
@media (prefers-reduced-motion: no-preference) {
  .pulse-icon-move {
    transition: transform 180ms ease-out;
  }

  .pulse-icon-reveal {
    animation: pulse-icon-reveal 180ms ease-out;
  }

  @keyframes pulse-icon-reveal {
    from { opacity: 0; }
    to { opacity: 1; }
  }
}

.cta-section {
  background-color: var(--ui-bg-elevated);
}

.training-section {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 40%, var(--ui-bg));
  background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22192%22%20height%3D%22192%22%20viewBox%3D%220%200%20192%20192%22%3E%3Cfilter%20id%3D%22grain%22%20x%3D%220%25%22%20y%3D%220%25%22%20width%3D%22100%25%22%20height%3D%22100%25%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeTurbulence%20type%3D%22fractalNoise%22%20baseFrequency%3D%22.8%22%20numOctaves%3D%223%22%20seed%3D%2212%22%20stitchTiles%3D%22stitch%22%2F%3E%3CfeColorMatrix%20type%3D%22matrix%22%20values%3D%221%200%200%200%200%201%200%200%200%200%201%200%200%200%200%200%200%200%200%20.20%22%2F%3E%3C%2Ffilter%3E%3Cpath%20fill%3D%22%23fff%22%20filter%3D%22url(%23grain)%22%20d%3D%22M0%200h192v192H0z%22%2F%3E%3C%2Fsvg%3E");
  background-blend-mode: soft-light;
}
</style>
