<script setup lang="ts">
import type { PageSectionProps } from '@nuxt/ui'
import type { ClubPulseResponse, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'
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
const recentArticleLimit = 7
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
      .limit(recentArticleLimit + (page.value?.highlights?.length ?? 0) + 1)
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
  const keepPrevious = isPartial && previousResult && (!latestResult || latestResult.match.date < previousResult.match.date)
  pulse.value = {
    ...response,
    recentMatches: keepPrevious ? previousResults : response.recentMatches,
    resultWindow: keepPrevious ? pulse.value?.resultWindow : response.resultWindow,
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
    .slice(0, recentArticleLimit)
})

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
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
})
const resultDayFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const resultWindowFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const mobileResultWindow = computed(() => pulse.value?.resultWindow)
const resultCountLabel = computed(() => {
  const count = mobileResultWindow.value?.matches.length ?? 0
  return count === 1 ? '1 Ergebnis' : `${count} Ergebnisse`
})
const resultWindowLabel = computed(() => {
  const window = mobileResultWindow.value
  return window && resultWindowFormatter.formatRange(new Date(`${window.from}T12:00:00Z`), new Date(`${window.to}T12:00:00Z`))
})
const resultDays = computed(() => {
  const byDay = new Map<string, ClubPulseTeamMatch[]>()
  for (const entry of mobileResultWindow.value?.matches ?? []) {
    const matches = byDay.get(entry.match.date) ?? []
    matches.push(entry)
    byDay.set(entry.match.date, matches)
  }
  return [...byDay.entries()]
})
const resultWindowMayBePartial = computed(() => pulse.value && pulse.value.availableTeams < pulse.value.configuredTeams)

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
}

const mobilePulseItems = computed(() => {
  const items: MobilePulseItem[] = []
  const tournament = tournamentHighlight.value
  const training = nextTraining.value
  if (tournament) {
    items.push({ id: 'tournament', to: tournament.path, label: `${tournament.title} · ${upcomingTournamentDate.value}` })
  }
  items.push({
    id: 'training',
    to: '#training',
    label: training
      ? `Training · ${mobileTrainingDateFormatter.format(new Date(`${training.date}T12:00:00Z`))} · ${training.youthTime} und ${training.adultTime} Uhr`
      : 'Trainingszeiten',
    compactLabel: training
      ? `Training · ${compactTrainingDateFormatter.format(new Date(`${training.date}T12:00:00Z`))} · ${training.youthTime} & ${training.adultTime}`
      : undefined,
  })
  if (mobileResultWindow.value?.matches.length) {
    items.push({ id: 'result', to: '/mannschaften', label: resultCountLabel.value })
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

// Keep the old combined menu available for comparison on the staging Worker.
const route = useRoute()
const { staging } = useAppConfig()
const pulsePreviewReady = ref(false)
const showPulseIsland = computed(() => staging && (!pulsePreviewReady.value || route.query['club-pulse'] !== 'menu'))
const pulseIconInfo = {
  tournament: { icon: 'i-lucide-calendar-days', label: 'Turnier' },
  training: { icon: 'i-lucide-clock-3', label: 'Training' },
  result: { icon: 'i-lucide-chart-no-axes-column', label: 'Ergebnisse' },
}
const selectedPulseId = ref<MobilePulseItem['id']>()
const resultPopoverOpen = ref(false)
const resultPopoverContent = {
  align: 'start',
  side: 'bottom',
  sideOffset: 5,
  collisionPadding: 12,
} as const

onMounted(() => {
  pulsePreviewReady.value = true
})

async function selectPulseItem(id: MobilePulseItem['id'], event: MouseEvent) {
  selectedPulseId.value = id
  resultPopoverOpen.value = false
  await nextTick()
  if (id === 'result') {
    resultPopoverOpen.value = true
  }
  else if (event.detail === 0) {
    document.querySelector<HTMLElement>('#mobile-club-pulse-island [data-active-pulse]')?.focus()
  }
}

function normalizeMatchScore(result?: string) {
  return result?.replace(/([,.]0)(?=\s*:|\s*$)/gu, '')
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
        <ul
          v-if="showPulseIsland"
          id="mobile-club-pulse-island"
          aria-label="Club-Pulse"
          class="inline-flex min-h-11 max-w-full items-center sm:gap-0.5"
        >
          <li
            v-for="item in mobilePulseItems"
            :key="item.id"
            class="min-w-0"
            :class="{ 'shrink-0': item.id !== (selectedPulseId ?? mobilePulseItem.id) }"
          >
            <UButton
              v-if="item.id !== (selectedPulseId ?? mobilePulseItem.id)"
              type="button"
              :aria-label="`${pulseIconInfo[item.id].label} anzeigen`"
              :title="pulseIconInfo[item.id].label"
              :icon="pulseIconInfo[item.id].icon"
              color="neutral"
              variant="link"
              size="xs"
              square
              class="min-h-11 min-w-10 justify-center rounded-full sm:min-w-11"
              :ui="{ leadingIcon: 'size-4' }"
              @click="selectPulseItem(item.id, $event)"
            />
            <UPopover
              v-else-if="item.id === 'result'"
              v-model:open="resultPopoverOpen"
              :content="resultPopoverContent"
              :ui="{ content: 'w-88 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl shadow-lg motion-reduce:animate-none' }"
            >
              <template #default="{ open }">
                <UButton
                  type="button"
                  data-active-pulse
                  :label="resultCountLabel"
                  :icon="pulseIconInfo.result.icon"
                  trailing-icon="i-lucide-chevron-down"
                  color="primary"
                  variant="soft"
                  size="xs"
                  class="min-h-8 max-w-full rounded-full px-2.5"
                  :ui="{ leadingIcon: 'size-4', trailingIcon: open ? 'size-3 rotate-180' : 'size-3' }"
                />
              </template>
              <template #content="{ close }">
                <div class="type-functional">
                  <header class="flex items-center justify-between gap-2 border-b border-default px-4 py-2.5">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-highlighted">
                        {{ resultCountLabel }}
                      </p>
                      <p class="text-xs text-muted">
                        {{ resultWindowLabel }}
                      </p>
                    </div>
                    <UButton
                      type="button"
                      icon="i-lucide-x"
                      aria-label="Spielergebnisse schließen"
                      color="neutral"
                      variant="link"
                      size="xs"
                      square
                      class="min-h-9 min-w-9 justify-center"
                      @click="close()"
                    />
                  </header>
                  <div class="max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain px-2.5 pb-2.5">
                    <div v-for="[date, matches] in resultDays" :key="date" class="pt-2">
                      <time :datetime="date" class="block px-1.5 pb-1 text-xs text-muted">
                        {{ resultDayFormatter.format(new Date(`${date}T12:00:00Z`)) }}
                      </time>
                      <ul class="divide-y divide-default/70">
                        <li v-for="{ match, team } in matches" :key="match.id">
                          <ULink
                            :to="team.path"
                            :prefetch="false"
                            class="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 py-2 text-xs no-underline hover:bg-elevated hover:no-underline focus-visible:outline-2 focus-visible:outline-primary"
                            @click="close()"
                          >
                            <span class="min-w-0 wrap-anywhere">
                              <span class="block" :class="match.home === team.name ? 'font-semibold text-highlighted' : 'text-toned'">{{ match.home }}</span>
                              <span class="block" :class="match.away === team.name ? 'font-semibold text-highlighted' : 'text-toned'">{{ match.away }}</span>
                            </span>
                            <UBadge color="neutral" variant="subtle" size="sm" class="font-semibold whitespace-nowrap tabular-nums">
                              {{ normalizeMatchScore(match.result) }}
                            </UBadge>
                          </ULink>
                        </li>
                      </ul>
                    </div>
                    <p v-if="resultWindowMayBePartial" class="px-1.5 pt-2 text-xs text-muted">
                      Nicht alle Mannschaftsdaten sind derzeit verfügbar.
                    </p>
                  </div>
                </div>
              </template>
            </UPopover>
            <UButton
              v-else
              :to="item.id === 'training' ? undefined : item.to"
              :prefetch="false"
              data-active-pulse
              :aria-label="item.label"
              :icon="pulseIconInfo[item.id].icon"
              color="primary"
              variant="soft"
              size="xs"
              class="min-h-8 max-w-full rounded-full px-1.5 no-underline hover:no-underline sm:px-2.5"
              :ui="{ leadingIcon: 'size-4' }"
              @click="item.id === 'training' && scrollToTraining()"
            >
              <span class="min-w-0 truncate">{{ item.compactLabel ?? item.label }}</span>
            </UButton>
          </li>
        </ul>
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
                      {{ item.label }}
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
            <li class="w-[85%] min-w-0 shrink-0 snap-start sm:w-1/2 xl:w-1/4">
              <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
                <span class="absolute inset-x-0 border-t border-default" />
                <span class="relative size-2.5 rounded-full bg-accented ring-4 ring-(--ui-bg)" />
              </div>
              <ULink
                to="/blog"
                aria-label="Zum Blog"
                :prefetch="false"
                class="group me-3 mt-3 block rounded-lg bg-elevated/45 p-3 no-underline hover:bg-elevated/70 hover:no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                @focus="revealArticleLink"
              >
                <span class="block text-sm text-muted">Vereinsblog</span>
                <span class="type-editorial mt-1 flex items-center gap-2 font-semibold text-highlighted">
                  Zum Blog
                  <UIcon name="i-lucide-arrow-right" class="size-4 shrink-0 text-primary" aria-hidden="true" />
                </span>
                <span class="mt-1 block text-sm text-muted">Weitere Beiträge aus dem Vereinsleben lesen.</span>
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
        <div class="type-functional space-y-8 text-lg leading-relaxed text-muted">
          <div>
            <h3 class="mb-2 text-xl font-semibold text-highlighted">
              Wöchentliches Training
            </h3>
            <TrainingTimes layout="rows" weekday-badge />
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
.training-section {
  background-color: color-mix(in oklab, var(--ui-bg-elevated) 40%, var(--ui-bg));
  background-image: url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22192%22%20height%3D%22192%22%20viewBox%3D%220%200%20192%20192%22%3E%3Cfilter%20id%3D%22grain%22%20x%3D%220%25%22%20y%3D%220%25%22%20width%3D%22100%25%22%20height%3D%22100%25%22%20color-interpolation-filters%3D%22sRGB%22%3E%3CfeTurbulence%20type%3D%22fractalNoise%22%20baseFrequency%3D%22.8%22%20numOctaves%3D%223%22%20seed%3D%2212%22%20stitchTiles%3D%22stitch%22%2F%3E%3CfeColorMatrix%20type%3D%22matrix%22%20values%3D%221%200%200%200%200%201%200%200%200%200%201%200%200%200%200%200%200%200%200%20.20%22%2F%3E%3C%2Ffilter%3E%3Cpath%20fill%3D%22%23fff%22%20filter%3D%22url(%23grain)%22%20d%3D%22M0%200h192v192H0z%22%2F%3E%3C%2Fsvg%3E");
  background-blend-mode: soft-light;
}
</style>
