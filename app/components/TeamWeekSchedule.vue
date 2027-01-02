<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useElementSize, useIntervalFn, useMediaQuery, useNow, useWindowSize } from '@vueuse/core'
import { berlinLeagueTime } from '~~/shared/constants/league'
import { filterScheduleWeek, formatMatchWeek, scheduleSelection, scheduleTeamQuery, scheduleWeekNumber } from '../utils/clubWeek'
import { scheduleAvailability } from '../utils/scheduleAvailability'
import { calendarEntryIndex, calendarWeek, mobileScheduleStart, scheduleEntryIndex, scheduleQuery, scheduleRows, scheduleTeamAlias, validScheduleDate, validScheduleMonth } from '../utils/scheduleList'
import HEventMonth from '../vendor/happydesigns/HEventMonth.vue'

const props = defineProps<{
  schedule?: LeagueSchedule
  teams: { title: string, path: string }[]
  status: string
  current: string
  seasonName: string
}>()
const emit = defineEmits<{ retry: [] }>()
const showScheduleLoading = useDelayedPending(() => props.status === 'pending')
const route = useRoute()
const router = useRouter()
const toast = useToast()
const clock = useNow({ scheduler: callback => useIntervalFn(callback, 60_000) })
const now = computed(() => berlinLeagueTime(clock.value.getTime()))
const season = computed(() => Number(props.seasonName.slice(0, 4)))
const paths = computed(() => props.teams.map(team => team.path))
const alias = computed(() => scheduleTeamAlias(route.query))
const selected = computed(() => scheduleSelection(paths.value, route.query.team ?? (alias.value ? route.query[alias.value] : undefined)))
const weeks = computed(() => props.schedule?.weeks.map(week => filterScheduleWeek(week, selected.value || paths.value)) ?? [])
const games = computed(() => weeks.value.flatMap(week => week.fixtures ?? []))
const availability = computed(() => scheduleAvailability(props.schedule, props.teams, selected.value))
const notice = computed(() => {
  if (props.status === 'missing') {
    return 'Für diese Saison ist kein Spielplan hinterlegt.'
  }
  if (props.status === 'error') {
    return games.value.length ? 'Aktualisierung fehlgeschlagen. Die angezeigten Spiele können veraltet sein.' : 'Der Spielplan konnte nicht geladen werden.'
  }
  return availability.value
})
const archive = computed(() => props.seasonName !== props.current ? props.seasonName : undefined)
const rows = computed(() => scheduleRows(games.value, props.seasonName))
const nextId = computed(() => archive.value ? undefined : nextLeagueMatchId(rows.value, clock.value))

const anchor = computed(() => archive.value ? `${season.value}-07-01` : now.value.date)
const { seasons: options, loading, partial, error, load } = useLeagueSeasons('all')
const seasons = computed(() => [...new Set([
  props.current,
  ...options.value.filter(item => item < props.current),
  ...(props.schedule && archive.value ? [archive.value] : []),
])].sort().reverse())

const openFilter = ref<'team' | 'season'>()
function setFilterOpen(filter: 'team' | 'season', open: boolean) {
  if (open || openFilter.value === filter) {
    openFilter.value = open ? filter : undefined
  }
}

const views = [
  { label: 'Liste', value: 'list', icon: 'i-lucide-list' },
  { label: 'Kalender', value: 'calendar', icon: 'i-lucide-calendar-days' },
] as const

const linkedDay = computed(() => validScheduleDate(route.query.date, anchor.value))
const linkedMonth = computed(() => validScheduleMonth(route.query.month, anchor.value))
const requested = computed(() => calendarWeek(route.query.week, anchor.value, linkedMonth.value))
const target = computed(() => requested.value ?? linkedDay.value ?? linkedMonth.value)
const targetIndex = computed(() => calendarEntryIndex(rows.value, target.value))
const calendar = computed(() => route.query.view === 'calendar' || (route.query.view !== 'list' && !!target.value))

const mobile = useMediaQuery('(width < 48rem)')
const toolbar = useTemplateRef('toolbar')
const { height: toolbarHeight } = useElementSize(toolbar, undefined, { box: 'border-box' })
const { height: screenHeight } = useWindowSize()
const pinToolbar = computed(() => mobile.value && !calendar.value && toolbarHeight.value > 0 && screenHeight.value >= 512 && toolbarHeight.value <= screenHeight.value / 4)
// Keep a pinned filter in place if changing it would shrink the list
// above the viewport and leave the visitor looking at the page footer.
watch([selected, season, calendar], () => {
  const bar = toolbar.value
  const section = bar?.parentElement
  if (mobile.value && section && bar && section.getBoundingClientRect().top < bar.getBoundingClientRect().top) {
    section.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
})

const expanded = ref(false)
watch([selected, season, () => requested.value?.from, linkedDay, linkedMonth], () => {
  expanded.value = false
})
const earlier = computed(() => {
  if (!mobile.value || expanded.value || route.hash) {
    return 0
  }
  if (targetIndex.value !== undefined) {
    return targetIndex.value > 1 ? targetIndex.value : 0
  }
  return archive.value || target.value ? 0 : mobileScheduleStart(rows.value)
})
const visibleRows = computed(() => earlier.value ? rows.value.slice(earlier.value) : rows.value)

async function revealEarlier() {
  // UTable keeps the keyed fixture link when older rows are prepended.
  const anchor = document.querySelector<HTMLAnchorElement>('#schedule-list tbody a')
  const top = anchor?.getBoundingClientRect().top
  expanded.value = true
  await nextTick()
  if (anchor?.isConnected && top !== undefined) {
    window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: 'instant' })
    // Prefer the newly revealed neighbour unless the sticky header covers it.
    const previous = anchor.closest('tr')?.previousElementSibling?.querySelector('a')
    const headerBottom = anchor.closest('table')?.tHead?.getBoundingClientRect().bottom ?? 0
    const target = previous && previous.getBoundingClientRect().top >= headerBottom ? previous : anchor
    target.focus({ preventScroll: true })
  }
}

function alignRow(list: HTMLElement, row: HTMLTableRowElement) {
  const head = row.closest('table')?.tHead
  if (!head) {
    return
  }
  const top = head.getBoundingClientRect().bottom
  const remaining = list.scrollHeight - list.clientHeight - list.scrollTop
  // Near the end, start on a whole row if the target still fits below it.
  let first: Element = row
  while (first.getBoundingClientRect().top - top > remaining && first.previousElementSibling) {
    first = first.previousElementSibling
  }
  const delta = Math.round(first.getBoundingClientRect().top - top)
  list.scrollBy({
    top: row.getBoundingClientRect().bottom - delta <= list.getBoundingClientRect().bottom + 1 ? delta : remaining,
    behavior: 'instant',
  })
}

// Keep the page heading in view. Use the space visible below it when
// deciding how many of the latest results fit alongside the next match.
function positionList(list: HTMLElement) {
  if (mobile.value) {
    return
  }
  const table = list.querySelector('table')
  const body = table?.tBodies[0]
  if (!body || !table?.tHead || list.scrollHeight <= list.clientHeight) {
    return
  }
  const visible = window.innerHeight - list.getBoundingClientRect().top
  const available = Math.min(list.clientHeight, visible) - table.tHead.getBoundingClientRect().height
  const index = targetIndex.value ?? scheduleEntryIndex(rows.value, nextId.value, (start, end) =>
    body.rows[end]!.getBoundingClientRect().bottom - body.rows[start]!.getBoundingClientRect().top <= available)
  if (index !== undefined) {
    alignRow(list, body.rows[index]!)
  }
}

const date = computed(() => requested.value ? undefined : linkedDay.value)
const month = computed(() => requested.value?.month ?? date.value?.slice(0, 7) ?? linkedMonth.value
  ?? (archive.value ? rows.value[0]?.date.slice(0, 7) : undefined) ?? anchor.value.slice(0, 7))
const monthGames = computed(() => rows.value.filter(game => game.date.startsWith(month.value)))
const coverage = computed(() => {
  const day = requested.value?.from ?? date.value
  return day ? weeks.value.find(week => week.from <= day && day <= week.to) : undefined
})
const agenda = computed(() => requested.value ? coverage.value?.fixtures ?? [] : monthGames.value.filter(game => game.date === date.value))
const calendarLabels = {
  week: 'Kalenderwoche',
  previous: 'Vorheriger Monat',
  next: 'Nächster Monat',
  today: 'Heute',
  loading: 'Spielplan wird geladen …',
  error: 'Spielplan derzeit nicht verfügbar.',
  empty: 'Keine Begegnungen für diesen Tag.',
  pick: 'Wähle einen Tag aus.',
  help: 'Mit Pfeil links am Zeilenanfang erreichst du die Kalenderwoche. Pfeiltasten bewegen den Fokus, Pos1 und Ende springen zum Wochenrand. Bild auf und ab wechseln den Monat, mit Umschalt das Jahr. Eingabe oder Leertaste wählt den Tag aus oder hebt die Auswahl auf.',
  count: (count: number) => count === 1 ? '1 Begegnung' : `${count} Begegnungen`,
  more: (count: number) => `+${count} weitere`,
}
const events = computed(() => games.value.map((game) => {
  const title = props.teams.find(team => team.path === game.path)?.title ?? game.own
  return {
    id: [game.path, game.date, game.time, game.home, game.away].join('|'),
    date: game.date,
    label: title.replace(/^(\d+)\. Jugendmannschaft$/u, 'Jugend $1'),
    description: [title, formatLeagueScore(game.result) || (game.time && `${game.time} Uhr`)].filter(Boolean).join(', '),
    confirmed: Boolean(game.result?.trim()) && game.date <= now.value.date,
  }
}))

function selectSeason(value: string) {
  if (value !== props.seasonName) {
    return replace({
      saison: value === props.current ? undefined : value.replace('/', '-'),
      view: calendar.value ? 'calendar' : undefined,
      date: undefined,
      week: undefined,
      month: undefined,
    })
  }
}

function selectWeek(monday: string) {
  if (requested.value?.from === monday) {
    return selectMonth(month.value)
  }
  return replace({
    view: 'calendar',
    week: monday,
    month: monday.startsWith(month.value) ? undefined : month.value,
    date: undefined,
  })
}

function selectDay(day: string, toggle = false) {
  if (toggle && !requested.value && day === linkedDay.value) {
    return selectMonth(month.value)
  }
  return replace({ view: 'calendar', week: undefined, month: undefined, date: day })
}

async function copyDayLink() {
  const { href } = router.resolve({
    path: route.path,
    query: { view: 'calendar', saison: archive.value?.replace('/', '-'), team: scheduleTeamQuery(selected.value), date: date.value },
  })
  try {
    await navigator.clipboard.writeText(new URL(href, window.location.origin).href)
    toast.add({ title: 'Link zum Spieltag kopiert', color: 'success' })
  }
  catch {
    toast.add({ title: 'Kopieren nicht möglich', color: 'error' })
  }
}

function selectMonth(target: string) {
  return replace({ view: 'calendar', week: undefined, month: target, date: undefined })
}

function replace(filters: Record<string, string | undefined>) {
  return router.replace({ query: scheduleQuery(route.query, filters), hash: route.hash })
}

// Switching views unmounts the table. Keep its offset local to this visit.
let listPosition: { season: string, team: string, target: number | undefined, top: number } | undefined
let openingList = false

function changeView(view: 'list' | 'calendar') {
  if (calendar.value !== (view === 'calendar')) {
    openingList = view === 'list'
    const list = document.getElementById('schedule-list')
    if (list) {
      listPosition = { season: props.seasonName, team: selected.value, target: targetIndex.value, top: list.scrollTop }
    }
    return replace({ view: view === 'calendar' || target.value ? view : undefined })
  }
}

// A calendar link can be opened and switched to the list before the fixtures arrive.
watch([calendar, () => props.status], ([inCalendar, status]) => {
  if (!openingList || inCalendar || status === 'pending') {
    return
  }
  openingList = false
  const list = document.getElementById('schedule-list')
  if (!list) {
    return
  }
  if (listPosition?.season === props.seasonName && listPosition.team === selected.value && listPosition.target === targetIndex.value) {
    list.scrollTop = listPosition.top
  }
  else if ((!archive.value || target.value) && !route.hash) {
    positionList(list)
  }
}, { flush: 'post' })

watchEffect(() => {
  if (!props.schedule || route.path !== '/spielplan') {
    return
  }
  const invalidWeek = route.query.week !== undefined && !requested.value
  const invalidDate = route.query.date !== undefined && (!linkedDay.value || !!requested.value)
  const invalidMonth = route.query.month !== undefined && (!linkedMonth.value || !!date.value || (!!requested.value && requested.value.month !== linkedMonth.value))
  const team = scheduleTeamQuery(selected.value)
  const saison = archive.value?.replace('/', '-')
  if (route.query.saison !== saison || invalidWeek || invalidDate || invalidMonth || (paths.value.length && (alias.value || team !== route.query.team))) {
    void replace({
      saison,
      ...invalidWeek && { week: undefined },
      ...invalidDate && { date: undefined },
      ...invalidMonth && { month: undefined },
      team,
    })
  }
})

onBeforeRouteLeave((to) => {
  if (to.path.startsWith('/mannschaften/')) {
    const schedulePosition = {
      path: route.fullPath,
      top: window.scrollY,
      expanded: expanded.value,
      listTop: document.getElementById('schedule-list')?.scrollTop,
    }
    window.history.replaceState({ ...window.history.state, schedulePosition }, '')
  }
})

onMounted(() => {
  const { schedulePosition, scroll } = window.history.state ?? {}
  const path = route.fullPath
  const restore = schedulePosition?.path === path ? schedulePosition : scroll
  expanded.value = !!restore?.expanded
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (!restore && (calendar.value || (archive.value && !target.value) || route.hash || navigation?.type === 'back_forward')) {
    return
  }

  const controller = new AbortController()
  const cancel = () => controller.abort()
  onBeforeUnmount(cancel)
  // The router may already try to restore scroll on the shorter loading page.
  // Its scroll event must not cancel restoring the eventual full table.
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart', ...restore ? [] : ['scroll']]) {
    window.addEventListener(event, cancel, { signal: controller.signal, passive: true })
  }
  watch(() => props.status, () => {
    requestAnimationFrame(() => {
      if (!controller.signal.aborted && path === route.fullPath && props.schedule) {
        const list = document.getElementById('schedule-list')
        if (restore) {
          if (list && restore.listTop !== undefined) {
            list.scrollTop = restore.listTop
          }
          window.scrollTo({ top: restore.top, behavior: 'instant' })
        }
        else if (list && !list.scrollTop) {
          positionList(list)
        }
      }
      cancel()
    })
  }, { flush: 'post', once: true })
})
</script>

<template>
  <section
    aria-label="Spielplan"
    class="space-y-8 scroll-mt-(--ui-header-height)"
    :style="{ '--schedule-toolbar': pinToolbar ? `${toolbarHeight}px` : '0px' }"
  >
    <div
      ref="toolbar"
      class="@container flex flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-2 sm:gap-y-3 max-md:-mt-2 max-md:mb-6 max-md:py-2"
      :class="{ 'sticky top-(--ui-header-height) z-10 -mx-1 bg-default px-1': pinToolbar }"
    >
      <div class="flex w-full flex-wrap items-center gap-2 @max-xs:contents md:w-auto">
        <TeamScheduleFilter
          :teams="teams"
          :open="openFilter === 'team'"
          :selected="selected"
          @update:open="setFilterOpen('team', $event)"
          @select="replace({ team: scheduleTeamQuery($event) })"
        />
        <TeamSeasonSelect
          :selected="seasonName"
          :seasons="seasons"
          :loading="loading"
          aria-label="Saison"
          :open="openFilter === 'season'"
          @update:open="setFilterOpen('season', $event)"
          @select="selectSeason"
          @load="load"
        />
      </div>
      <UFieldGroup class="@max-xs:ms-auto md:ms-auto" size="sm" aria-label="Ansicht" role="group">
        <UButton
          v-for="view in views"
          :key="view.value"
          color="neutral"
          :variant="calendar === (view.value === 'calendar') ? 'subtle' : 'outline'"
          class="aria-pressed:text-highlighted aria-[pressed=false]:text-muted"
          :aria-pressed="calendar === (view.value === 'calendar')"
          :icon="view.icon"
          :label="view.label"
          @click="changeView(view.value)"
        />
      </UFieldGroup>
      <div
        v-if="games.length || status === 'pending'"
        role="group"
        aria-label="Spielplanaktionen"
        class="flex min-h-7 flex-wrap items-center gap-1 ms-auto md:ms-2"
      >
        <TeamScheduleDownload v-if="games.length" :games="games" :season="seasonName" :team="scheduleTeamQuery(selected)" :incomplete="!!notice" />
      </div>
    </div>
    <p v-if="(error || partial) && !notice" role="status" class="text-sm text-muted">
      <template v-if="error">
        Saisonliste derzeit nicht verfügbar.
      </template>
      <template v-else>
        Die Saisonliste ist unvollständig.
      </template>
    </p>
    <div v-if="notice" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted" :class="{ 'min-h-[50svh] content-start': !games.length }">
      <p role="status">
        {{ notice }}
      </p>
      <UButton v-if="status === 'missing'" variant="link" class="px-0" @click="selectSeason(current)">
        Zur aktuellen Saison
      </UButton>
      <UButton v-else variant="link" class="px-0" :disabled="status === 'pending'" :loading="showScheduleLoading" @click="emit('retry')">
        Erneut versuchen
      </UButton>
    </div>
    <p v-if="!schedule && !notice" role="status" :aria-busy="status === 'pending'" class="min-h-[50svh] text-muted">
      <span v-if="showScheduleLoading">Spielplan wird geladen …</span>
    </p>
    <template v-if="schedule && (!notice || games.length)">
      <HEventMonth
        v-if="calendar"
        class="schedule-month"
        locale="de-DE"
        :labels="calendarLabels"
        :items="events"
        :today="now.date"
        :month="month"
        :selected="date"
        :selected-week="requested?.from"
        :week-number="scheduleWeekNumber"
        :min="`${season}-07-01`"
        :max="`${season + 1}-06-30`"
        @select="selectDay"
        @select-week="selectWeek"
        @update:month="selectMonth"
      >
        <template #item="{ item }">
          <span
            class="block truncate bg-elevated px-1.5"
            :class="item.confirmed ? 'text-toned' : 'text-highlighted'"
          >{{ item.label }}</span>
        </template>
        <template #compact="{ visible, hidden }">
          <span
            v-for="item in visible"
            :key="item.id"
            class="size-1 rounded-full bg-current"
            :class="{ 'opacity-70': item.confirmed }"
          />
          <span v-if="hidden">+{{ hidden }}</span>
        </template>
        <template #overview="{ monthLabel }">
          <section class="min-w-0 space-y-4" aria-labelledby="agenda-month">
            <h2 id="agenda-month" class="type-functional text-lg font-semibold text-highlighted">
              Begegnungen im {{ monthLabel }}
            </h2>
            <TeamScheduleCards v-if="monthGames.length" :games="monthGames" :season="seasonName" stacked />
            <p v-else class="text-sm text-muted">
              Für diesen Monat liegen keine Begegnungen vor.
            </p>
          </section>
        </template>
        <template #detail="{ date: selectedDate }">
          <section class="min-w-0 space-y-4" aria-labelledby="agenda-day">
            <div class="flex items-center justify-between gap-2">
              <h2 id="agenda-day" class="type-functional text-lg font-semibold text-highlighted">
                {{ requested ? `KW ${scheduleWeekNumber(requested.from)} · ${formatMatchWeek(requested)}` : formatLeagueDate(selectedDate) }}
              </h2>
              <UTooltip v-if="!requested" text="Link zu diesem Tag kopieren">
                <UButton
                  aria-label="Link zu diesem Tag kopieren" icon="i-lucide-link"
                  color="neutral" variant="ghost" size="sm" square @click="copyDayLink"
                />
              </UTooltip>
            </div>
            <TeamScheduleCards v-if="agenda.length" :games="agenda" :season="seasonName" stacked :single-day="!requested" />
            <p v-else class="text-sm text-muted">
              {{ coverage?.partial === false ? 'Spielfrei' : 'Für diesen Zeitraum liegen keine gesicherten Begegnungen vor.' }}
            </p>
          </section>
        </template>
      </HEventMonth>
      <p v-else-if="!games.length" role="status" class="min-h-[50svh] text-muted">
        Für diese Auswahl sind keine Begegnungen hinterlegt.
      </p>
      <TeamMatchTable
        v-else
        :matches="visibleRows"
        :season="seasonName"
        :next-id="nextId"
        :page-scroll="mobile"
        :earlier="earlier"
        @show-earlier="revealEarlier"
      />
    </template>
    <span v-if="calendar" role="status" class="sr-only">
      <template v-if="schedule">
        {{ requested ? formatMatchWeek(requested) : date ? formatLeagueDate(date) : 'Monatsübersicht' }}
        · {{ calendarLabels.count(requested || date ? agenda.length : monthGames.length) }}
      </template>
    </span>
  </section>
</template>

<style scoped>
.schedule-month :deep(.month-panel) {
  border-radius: calc(var(--ui-radius) * 2);
}

.schedule-month :deep(.month-head),
.schedule-month :deep(thead) {
  background: color-mix(in oklab, var(--ui-bg-elevated) 50%, transparent);
}

.schedule-month :deep(.month-detail) {
  background: transparent;
  border: 0;
  padding: 0;
}

.schedule-month :deep(.month-detail > p) {
  color: var(--ui-text-muted);
}

.schedule-month :deep(td[data-outside]:empty),
.schedule-month :deep(.month-item) {
  background: transparent;
}

.schedule-month :deep(td:not([data-outside],[aria-selected=true]) button:not([aria-current]):not(:has(.month-item))) {
  color: var(--ui-text-muted);
}

.schedule-month :deep(td:has(.month-item) .day-number) {
  font-weight: 650;
}
</style>
