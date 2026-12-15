<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useNow } from '@vueuse/core'
import { berlinLeagueTime, currentLeagueSeason } from '~~/shared/constants/league'
import { filterScheduleWeek, formatMatchWeek, scheduleSelection, scheduleTeamQuery } from '../utils/clubWeek'
import { scheduleDateInMonth, scheduleList, scheduleQuery, scheduleTeamAlias, validScheduleDate } from '../utils/scheduleList'
import HEventMonth from '../vendor/happydesigns/HEventMonth.vue'

const props = defineProps<{
  schedule?: LeagueSchedule
  teams: { title: string, path: string }[]
  status: string
}>()
const route = useRoute()
const router = useRouter()
const clock = useNow({ interval: 60_000 })
const now = computed(() => berlinLeagueTime(clock.value.getTime()))
const season = computed(() => Number(currentLeagueSeason(clock.value.getTime()).slice(0, 4)))
const paths = computed(() => props.teams.map(team => team.path))
const alias = computed(() => scheduleTeamAlias(route.query))
const selected = computed(() => scheduleSelection(paths.value, route.query.team ?? (alias.value ? route.query[alias.value] : undefined)))
const weeks = computed(() => props.schedule?.weeks.map(week => filterScheduleWeek(week, selected.value || paths.value)) ?? [])
const games = computed(() => weeks.value.flatMap(week => week.fixtures ?? []))
const groups = computed(() => scheduleList(games.value, now.value))
const views = [
  { label: 'Liste', value: 'list', icon: 'i-lucide-list' },
  { label: 'Kalender', value: 'calendar', icon: 'i-lucide-calendar-days' },
] as const
const pageSize = 6
const limits = reactive({ upcoming: pageSize, pending: pageSize, results: pageSize })
const sections = computed(() => [
  { id: 'upcoming', title: 'Nächste Begegnungen', more: 'Weitere Termine', empty: 'Keine weiteren Termine bekannt.' },
  { id: 'pending', title: 'Ergebnis ausstehend', more: 'Weitere Begegnungen', empty: '' },
  { id: 'results', title: 'Letzte Ergebnisse', more: 'Weitere Ergebnisse', empty: 'Noch keine Ergebnisse gemeldet.' },
] as const)

// Incoming Club Pulse links refer to a whole week, including empty weeks.
// An explicit day selection replaces that range. Filtering never changes it.
const requested = computed(() => weeks.value.find(week => week.from === route.query.week))
const weekView = computed(() => props.schedule ? !!requested.value : !!route.query.week)
const calendar = computed(() => route.query.view === 'calendar' || (route.query.view !== 'list' && weekView.value))
const date = computed(() => requested.value?.from
  ?? validScheduleDate(route.query.date, now.value.date)
  ?? now.value.date)
const coverage = computed(() => weeks.value.find(week => week.from <= date.value && date.value <= week.to))
const agenda = computed(() => requested.value?.fixtures ?? games.value.filter(game => game.date === date.value))
const month = computed(() => date.value.slice(0, 7))
const calendarLabels = {
  previous: 'Vorheriger Monat',
  next: 'Nächster Monat',
  today: 'Heute',
  loading: 'Spielplan wird geladen …',
  error: 'Spielplan derzeit nicht verfügbar.',
  empty: 'Keine Begegnungen für diesen Tag.',
  pick: 'Wähle einen Tag aus.',
  help: 'Pfeiltasten wechseln den Tag, Pos1 und Ende springen zum Wochenrand. Bild auf und ab wechseln den Monat, mit Umschalt das Jahr.',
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

function selectDay(day: string) {
  return replace({ view: 'calendar', week: undefined, date: day })
}

function selectMonth(target: string) {
  const matches = events.value.filter(event => event.date.startsWith(`${target}-`))
  return selectDay((target > month.value ? matches[0] : matches.at(-1))?.date ?? `${target}-01`)
}

function replace(filters: Record<string, string | undefined>) {
  return router.replace({ query: scheduleQuery(route.query, filters), hash: route.hash })
}

function changeView(view: 'list' | 'calendar') {
  if (calendar.value === (view === 'calendar')) {
    return
  }
  const chosen = validScheduleDate(route.query.date, now.value.date)
  if (view === 'calendar') {
    return replace({ view, date: weekView.value ? undefined : chosen ?? scheduleDateInMonth(games.value, now.value.date) })
  }
  return replace({ view: weekView.value ? 'list' : undefined })
}

watchEffect(() => {
  if (!props.schedule || route.path !== '/spielplan') {
    return
  }
  const invalidWeek = route.query.week !== undefined && !requested.value
  const invalidDate = route.query.date !== undefined && !validScheduleDate(route.query.date, now.value.date)
  const team = scheduleTeamQuery(selected.value)
  if (invalidWeek || invalidDate || (paths.value.length && (alias.value || team !== route.query.team))) {
    void replace({ ...invalidWeek && { week: undefined }, ...invalidDate && { date: undefined }, team })
  }
})

async function showMore(id: keyof typeof limits) {
  const index = limits[id]
  limits[id] += pageSize
  await nextTick()
  document.getElementById(id)?.querySelectorAll('a')[index]?.focus({ preventScroll: true })
}

onBeforeRouteLeave((to) => {
  if (to.path.startsWith('/mannschaften/')) {
    const schedulePosition = { path: route.fullPath, top: window.scrollY, limits: { ...limits } }
    window.history.replaceState({ ...window.history.state, schedulePosition }, '')
  }
})

onMounted(() => {
  const position = window.history.state?.schedulePosition
  if (position?.path !== route.fullPath) {
    return
  }
  Object.assign(limits, position.limits)
  watchEffect(() => {
    if (props.schedule) {
      requestAnimationFrame(() => {
        if (position.path === route.fullPath) {
          window.scrollTo({ top: position.top, behavior: 'instant' })
        }
      })
    }
  })
})
</script>

<template>
  <section aria-label="Spielplan" class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <TeamScheduleFilter
        :teams="teams"
        :selected="selected"
        @select="replace({ team: scheduleTeamQuery($event) })"
      />
      <UFieldGroup size="sm" aria-label="Ansicht" role="group">
        <UButton
          v-for="view in views"
          :key="view.value"
          color="neutral"
          :variant="calendar === (view.value === 'calendar') ? 'solid' : 'outline'"
          :aria-pressed="calendar === (view.value === 'calendar')"
          :icon="view.icon"
          :label="view.label"
          @click="changeView(view.value)"
        />
      </UFieldGroup>
    </div>
    <p v-if="status === 'error'" role="status" class="text-muted">
      Spielplan derzeit nicht verfügbar.
    </p>
    <p v-else-if="!schedule" role="status" class="min-h-[50svh] text-muted">
      Spielplan wird geladen …
    </p>
    <HEventMonth
      v-else-if="calendar"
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
          class="block truncate px-1.5"
          :class="item.confirmed ? 'text-muted' : 'bg-primary/10 text-highlighted'"
        >{{ item.label }}</span>
      </template>
      <template #compact="{ visible, hidden }">
        <span
          v-for="item in visible"
          :key="item.id"
          class="size-1 rounded-full"
          :class="item.confirmed ? 'bg-current' : 'bg-primary'"
        />
        <span v-if="hidden">+{{ hidden }}</span>
      </template>
      <template #detail>
        <section class="min-w-0 space-y-4" aria-labelledby="agenda-day">
          <h2 id="agenda-day" class="type-functional text-lg font-semibold text-highlighted">
            {{ requested ? formatMatchWeek(requested) : formatLeagueDate(date) }}
          </h2>
          <TeamScheduleCards v-if="agenda.length" :games="agenda" stacked />
          <p v-else class="text-sm text-muted">
            {{ coverage?.partial === false ? 'Spielfrei' : 'Für diesen Zeitraum liegen keine gesicherten Begegnungen vor.' }}
          </p>
        </section>
      </template>
    </HEventMonth>
    <p v-else-if="!games.length" role="status" class="text-muted">
      {{ weeks.length && weeks.every(week => week.partial === false) ? 'Keine Begegnungen im erfassten Zeitraum.' : 'Für diese Auswahl liegen keine gesicherten Begegnungen vor.' }}
    </p>
    <template v-else>
      <template v-for="section in sections" :key="section.id">
        <section
          v-if="groups[section.id].length || section.id !== 'pending'"
          :id="section.id"
          class="space-y-3"
          :aria-labelledby="`title-${section.id}`"
        >
          <h2 :id="`title-${section.id}`" class="type-functional text-lg font-semibold text-highlighted">
            {{ section.title }}
          </h2>
          <TeamScheduleCards v-if="groups[section.id].length" :games="groups[section.id].slice(0, limits[section.id])" />
          <p v-else class="text-sm text-muted">
            {{ section.empty }}
          </p>
          <UButton
            v-if="groups[section.id].length > limits[section.id]"
            variant="outline"
            color="neutral"
            :label="section.more"
            @click="showMore(section.id)"
          />
        </section>
      </template>
    </template>
  </section>
</template>
