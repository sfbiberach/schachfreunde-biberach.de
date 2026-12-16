<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useElementSize, useNow, useWindowSize } from '@vueuse/core'
import { berlinLeagueTime } from '~~/shared/constants/league'
import { filterScheduleWeek, formatMatchWeek, scheduleSelection, scheduleTeamQuery } from '../utils/clubWeek'
import { scheduleEntryIndex, scheduleQuery, scheduleRows, scheduleTeamAlias, validScheduleDate, validScheduleMonth } from '../utils/scheduleList'
import HEventMonth from '../vendor/happydesigns/HEventMonth.vue'

const props = defineProps<{
  schedule?: LeagueSchedule
  teams: { title: string, path: string }[]
  status: string
  current: string
  seasonName: string
}>()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const clock = useNow({ interval: 60_000 })
const now = computed(() => berlinLeagueTime(clock.value.getTime()))
const season = computed(() => Number(props.seasonName.slice(0, 4)))
const paths = computed(() => props.teams.map(team => team.path))
const alias = computed(() => scheduleTeamAlias(route.query))
const selected = computed(() => scheduleSelection(paths.value, route.query.team ?? (alias.value ? route.query[alias.value] : undefined)))
const weeks = computed(() => props.schedule?.weeks.map(week => filterScheduleWeek(week, selected.value || paths.value)) ?? [])
const games = computed(() => weeks.value.flatMap(week => week.fixtures ?? []))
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

// Incoming Club Pulse links refer to a whole week, including empty weeks.
// An explicit day selection replaces that range. Filtering never changes it.
const requested = computed(() => weeks.value.find(week => week.from === route.query.week))
const weekView = computed(() => props.schedule ? !!requested.value : !!route.query.week)
const linkedDay = computed(() => validScheduleDate(route.query.date, anchor.value))
const linkedMonth = computed(() => validScheduleMonth(route.query.month, anchor.value))
const hasTarget = computed(() => weekView.value || !!linkedDay.value || !!linkedMonth.value)
const calendar = computed(() => route.query.view === 'calendar' || (route.query.view !== 'list' && hasTarget.value))
const toolbar = useTemplateRef('toolbar')
const { height: toolbarHeight } = useElementSize(toolbar, undefined, { box: 'border-box' })
const { height: viewportHeight } = useWindowSize()
// With little vertical room keep only the column headings pinned.
const pinToolbar = computed(() => !calendar.value && rows.value.length > 0
  && viewportHeight.value >= 640 && toolbarHeight.value < viewportHeight.value / 4)

function rowOffset(head: HTMLTableSectionElement) {
  return Number.parseFloat(getComputedStyle(head).top) + head.getBoundingClientRect().height
}

function jumpToMatch() {
  const target = document.getElementById('next-fixture')
  const row = target?.closest('tr')
  const head = target?.closest('table')?.tHead
  if (!target || !row || !head) {
    return
  }
  target.focus({ preventScroll: true })
  window.scrollBy({ top: Math.ceil(row.getBoundingClientRect().top - rowOffset(head)), behavior: 'instant' })
}

// A plain visit may start at the most recent results. Never move focus or
// override an explicit destination, browser restoration or ongoing interaction.
function positionList() {
  const table = toolbar.value?.parentElement?.querySelector('table')
  const body = table?.tBodies[0]
  if (!body || !table?.tHead || calendar.value || archive.value || window.scrollY) {
    return
  }
  const offset = rowOffset(table.tHead)
  const bottom = window.innerHeight - offset
  const index = scheduleEntryIndex(rows.value, nextId.value, (start, end) => {
    return body.rows[end]!.getBoundingClientRect().bottom - body.rows[start]!.getBoundingClientRect().top <= bottom
  })
  if (index === undefined) {
    return
  }
  const next = document.getElementById('next-fixture')?.closest('tr')
  const last = next ?? body.rows[body.rows.length - 1]
  if (last && last.getBoundingClientRect().bottom > window.innerHeight) {
    window.scrollBy({ top: Math.ceil(body.rows[index]!.getBoundingClientRect().top - offset), behavior: 'instant' })
  }
}

const date = computed(() => requested.value?.from ?? linkedDay.value)
const month = computed(() => date.value?.slice(0, 7) ?? linkedMonth.value
  ?? (archive.value ? rows.value[0]?.date.slice(0, 7) : undefined) ?? anchor.value.slice(0, 7))
const monthGames = computed(() => rows.value.filter(game => game.date.startsWith(month.value)))
const coverage = computed(() => {
  const day = date.value
  return day ? weeks.value.find(week => week.from <= day && day <= week.to) : undefined
})
const agenda = computed(() => requested.value?.fixtures ?? monthGames.value.filter(game => game.date === date.value))
const calendarLabels = {
  previous: 'Vorheriger Monat',
  next: 'Nächster Monat',
  today: 'Heute',
  loading: 'Spielplan wird geladen …',
  error: 'Spielplan derzeit nicht verfügbar.',
  empty: 'Keine Begegnungen für diesen Tag.',
  pick: 'Wähle einen Tag aus.',
  help: 'Pfeiltasten bewegen den Fokus, Pos1 und Ende springen zum Wochenrand. Bild auf und ab wechseln den Monat, mit Umschalt das Jahr. Eingabe oder Leertaste wählt den Tag aus oder hebt die Auswahl auf.',
  count: (count: number) => count === 1 ? '1 Begegnung' : `${count} Begegnungen`,
  more: (count: number) => `+${count} weitere`,
}
const events = computed(() => games.value.map((game) => {
  const title = props.teams.find(team => team.path === game.path)?.title ?? game.own
  return {
    id: [game.path, game.date, game.time, game.home, game.away].join('|'),
    date: game.date,
    label: title.replace(/^(\d+)\. Jugendmannschaft$/u, 'Jugend $1'),
    description: [title, game.result || (game.time && `${game.time} Uhr`)].filter(Boolean).join(', '),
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

async function changeView(view: 'list' | 'calendar') {
  if (calendar.value === (view === 'calendar')) {
    return
  }
  // The toolbar stops sticking in calendar mode. Keep its controls in view
  // even if the previous list was scrolled many screens down.
  const top = pinToolbar.value ? toolbar.value?.getBoundingClientRect().top : undefined
  await replace({ view: view === 'calendar' || hasTarget.value ? view : undefined })
  if (top !== undefined && toolbar.value && calendar.value) {
    window.scrollBy({ top: toolbar.value.getBoundingClientRect().top - top, behavior: 'instant' })
  }
}

watchEffect(() => {
  if (!props.schedule || route.path !== '/spielplan') {
    return
  }
  const invalidWeek = route.query.week !== undefined && !requested.value
  const invalidDate = route.query.date !== undefined && (!linkedDay.value || !!requested.value)
  const invalidMonth = route.query.month !== undefined && (!linkedMonth.value || !!linkedDay.value || !!requested.value)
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
    const schedulePosition = { path: route.fullPath, top: window.scrollY }
    window.history.replaceState({ ...window.history.state, schedulePosition }, '')
  }
})

onMounted(() => {
  const { schedulePosition, scroll } = window.history.state ?? {}
  const path = route.fullPath
  const restore = schedulePosition?.path === path ? schedulePosition : scroll
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (!restore && (path !== '/spielplan' || navigation?.type === 'back_forward' || window.scrollY)) {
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
        if (restore) {
          window.scrollTo({ top: restore.top, behavior: 'instant' })
        }
        else {
          positionList()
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
    class="space-y-6"
    :style="{ '--schedule-toolbar': `${pinToolbar ? toolbarHeight : 0}px` }"
  >
    <div
      ref="toolbar"
      class="@container flex flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-2 sm:gap-y-3"
      :class="{
        'max-sm:[@media(min-height:640px)]:py-2': !calendar,
        'sticky top-(--ui-header-height) z-10 -mx-px bg-default px-px': pinToolbar,
      }"
    >
      <div class="flex w-full flex-wrap items-center gap-2 @max-xs:contents sm:w-auto">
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
      <UFieldGroup class="@max-xs:ms-auto sm:ms-auto" size="sm" aria-label="Ansicht" role="group">
        <UButton
          v-for="view in views"
          :key="view.value"
          color="neutral"
          :variant="calendar === (view.value === 'calendar') ? 'subtle' : 'outline'"
          class="ring-default aria-pressed:text-highlighted aria-[pressed=false]:text-muted"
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
        class="flex min-h-7 flex-wrap items-center gap-1 ms-auto sm:order-first sm:basis-full sm:justify-end"
      >
        <UButton
          v-if="!calendar && nextId && rows[0]?.id !== nextId"
          color="neutral"
          variant="ghost"
          size="sm"
          class="max-sm:text-muted max-sm:font-normal"
          trailing-icon="i-lucide-arrow-down"
          aria-controls="next-fixture"
          @click="jumpToMatch"
        >
          <span class="sm:hidden">Nächstes Spiel</span>
          <span class="hidden sm:inline">Zum nächsten Spiel</span>
        </UButton>
        <TeamScheduleDownload v-if="games.length" :games="games" :season="seasonName" :team="scheduleTeamQuery(selected)" />
      </div>
    </div>
    <p v-if="error || partial || schedule?.incomplete" role="status" class="text-sm text-muted">
      <template v-if="error">
        Saisonliste derzeit nicht verfügbar.
      </template>
      <template v-else>
        {{ partial ? 'Die Saisonliste ist unvollständig.' : 'Einzelne historische Spielpläne sind nicht verfügbar.' }}
      </template>
    </p>
    <p v-if="status === 'error'" role="status" class="text-muted">
      Spielplan derzeit nicht verfügbar.
    </p>
    <p v-else-if="!schedule" role="status" class="min-h-[50svh] text-muted">
      Spielplan wird geladen …
    </p>
    <HEventMonth
      v-else-if="calendar"
      class="schedule-month"
      locale="de-DE"
      :labels="calendarLabels"
      :items="events"
      :today="now.date"
      :month="month"
      :selected="date"
      :min="`${season}-07-01`"
      :max="`${season + 1}-06-30`"
      @select="selectDay"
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
              {{ requested ? formatMatchWeek(requested) : formatLeagueDate(selectedDate) }}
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
    <p v-else-if="!games.length" role="status" class="text-muted">
      {{ weeks.length && weeks.every(week => week.partial === false) ? 'Keine Begegnungen im erfassten Zeitraum.' : 'Für diese Auswahl liegen keine gesicherten Begegnungen vor.' }}
    </p>
    <TeamMatchTable v-else :matches="rows" :season="seasonName" :next-id="nextId" />
    <span v-if="calendar" role="status" class="sr-only">
      <template v-if="schedule">
        {{ requested ? formatMatchWeek(requested) : date ? formatLeagueDate(date) : 'Monatsübersicht' }}
        · {{ calendarLabels.count(date ? agenda.length : monthGames.length) }}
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
