<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useElementSize, useWindowSize } from '@vueuse/core'
import { formatFixtureTeam, formatMatchWeek, formatScheduleMonday, scheduleAgenda, scheduleSelection, scheduleSlots, scheduleTeamQuery, scheduleWeekNumber } from '../utils/clubWeek'

const props = defineProps<{
  schedule?: LeagueSchedule
  teams: { title: string, path: string }[]
  status: string
}>()
const route = useRoute()
const router = useRouter()
const weeks = computed(() => props.schedule?.weeks ?? [])
const paths = computed(() => props.teams.map(team => team.path))
const selected = computed(() => scheduleSelection(paths.value, route.query.team))
const requested = computed(() => weeks.value.find(week => week.from === route.query.week))
const current = computed(() => props.schedule?.current)
const target = computed(() => requested.value?.from ?? current.value)
const agenda = computed(() => {
  const teams = props.teams.filter(team => selected.value.includes(team.path))
  return scheduleAgenda(weeks.value, selected.value, target.value, current.value).map(week => ({
    from: week.from,
    to: week.to,
    slots: scheduleSlots(week, teams).map(slot => ({
      ...slot,
      cards: slot.games.map(game => ({
        game,
        points: splitLeagueScore(game.result),
        own: ownScoreSide(game, game.own),
      })),
    })),
  }))
})
const weekOptions = computed(() => agenda.value.map(week => ({
  label: formatScheduleMonday(week.from) + (week.from === current.value ? ' · Aktuell' : ''),
  value: week.from,
})))
const toolbar = useTemplateRef('toolbar')
const { height } = useElementSize(toolbar, undefined, { box: 'border-box' })

const { height: viewportHeight } = useWindowSize()
const sticky = computed(() => height.value < viewportHeight.value / 3)

function replace(filters: { week?: string, team?: string | string[] }) {
  return router.replace({ query: { ...route.query, ...filters }, hash: route.hash })
}

// Wait for the server's Berlin week range before normalizing a deep link.
watchEffect(() => {
  if (!props.schedule || route.path !== '/spielplan') {
    return
  }
  const invalidWeek = route.query.week !== undefined && !requested.value
  const team = scheduleTeamQuery(paths.value, selected.value)
  if (invalidWeek || (paths.value.length && JSON.stringify(team) !== JSON.stringify(route.query.team))) {
    void replace({ ...invalidWeek && { week: undefined }, team })
  }
})

// Only a deliberate jump should take focus from the controls.
function revealWeek(from: string, focus = false) {
  const heading = document.getElementById(`week-${from}`)
  if (focus) {
    heading?.focus({ preventScroll: true })
  }
  heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
}

async function jump(from: string) {
  await replace({ week: from })
  await nextTick()
  revealWeek(from, true)
}

// Nuxt can restore scroll before the asynchronous list has any height.
onBeforeRouteLeave((to) => {
  if (to.path.startsWith('/mannschaften/')) {
    const schedulePosition = { path: route.fullPath, top: window.scrollY }
    window.history.replaceState({ ...window.history.state, schedulePosition }, '')
  }
})

// Position the document in the same render as the async cards, before the
// first paint of the season. Only a deliberate jump moves keyboard focus.
function restorePosition() {
  if (!target.value) {
    return
  }
  const position = window.history.state?.schedulePosition
  if (position?.path === route.fullPath) {
    // Let Nuxt finish restoring the history entry before correcting its
    // position against the full list instead of the loading placeholder.
    requestAnimationFrame(() => {
      if (toolbar.value && position.path === route.fullPath) {
        window.scrollTo({ top: position.top, behavior: 'instant' })
      }
    })
  }
  else {
    revealWeek(target.value)
  }
}

onMounted(() => {
  if (target.value) {
    restorePosition()
  }
  else {
    watch(target, restorePosition, { once: true, flush: 'post' })
  }
})

// Keep a surviving visible week in place when filtering removes cards above it.
async function filterTeams(value: string[]) {
  const bar = toolbar.value
  const rect = bar?.getBoundingClientRect()
  const anchor = bar && rect && sticky.value && rect.top <= Number.parseFloat(getComputedStyle(bar).top) + 1
    ? Array.from(document.querySelectorAll('h2[id^="week-"]')).find((heading) => {
        const top = heading.getBoundingClientRect().top
        return top >= rect.bottom && top < window.innerHeight
      })
    : undefined
  const before = anchor?.getBoundingClientRect().top
  await replace({ team: scheduleTeamQuery(paths.value, value) })
  await nextTick()
  if (before !== undefined && anchor?.isConnected) {
    const delta = anchor.getBoundingClientRect().top - before
    if (delta) {
      window.scrollBy({ top: delta, behavior: 'instant' })
    }
  }
}
</script>

<template>
  <section aria-label="Spielwochen" :style="{ '--week-offset': `calc(var(--ui-header-height) + ${sticky ? height : 0}px + 1rem)` }">
    <div
      ref="toolbar"
      class="z-10 flex flex-wrap items-center justify-between gap-3 bg-default py-3"
      :class="{ 'sticky top-(--ui-header-height)': sticky }"
    >
      <TeamScheduleFilter
        :teams="teams"
        :model-value="selected"
        @update:model-value="filterTeams"
      />
      <USelect
        model-value=""
        :items="weekOptions"
        :disabled="!weekOptions.length || !selected.length"
        size="sm"
        aria-label="Zur Spielwoche springen"
        placeholder="Zur Spielwoche"
        class="w-full sm:w-56"
        :ui="{ placeholder: 'text-toned', itemLabel: 'whitespace-normal wrap-anywhere' }"
        @update:model-value="jump"
      />
    </div>

    <p v-if="status === 'error'" role="status" class="py-4 text-muted">
      Spielplan derzeit nicht verfügbar.
    </p>
    <p v-else-if="!schedule" role="status" class="py-4 text-muted">
      Spielplan wird geladen …
    </p>
    <p v-else-if="!selected.length" role="status" class="py-4 text-muted">
      Keine Mannschaft ausgewählt.
    </p>
    <div v-else class="space-y-8 pt-4">
      <section v-for="week in agenda" :key="week.from" :aria-labelledby="`week-${week.from}`" class="space-y-3">
        <h2
          :id="`week-${week.from}`"
          :aria-current="week.from === current ? 'date' : undefined"
          tabindex="-1"
          class="type-functional w-fit scroll-mt-(--week-offset) text-lg font-semibold text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span class="me-1 text-sm font-medium text-muted">KW {{ scheduleWeekNumber(week.from) }}</span>
          {{ formatMatchWeek(week) }}
          <UBadge v-if="week.from === current" label="Aktuell" variant="soft" size="sm" class="ms-1 align-middle" />
        </h2>
        <UPageGrid as="ul" class="gap-3">
          <UCard
            v-for="{ team, cards, opponent, bye } in week.slots"
            :key="team.path"
            as="li"
            :aria-label="team.title"
            variant="subtle"
            class="ring-inset"
            :ui="{ body: 'flex h-full flex-col justify-center p-0 sm:p-0' }"
          >
            <ULink
              v-for="{ game, points, own } in cards"
              :key="[game.date, game.time, game.home, game.away].join('|')"
              :to="game.path"
              :prefetch="false"
              class="block flex-1 scroll-mt-(--week-offset) px-3 py-2 text-sm text-toned hover:bg-elevated focus-visible:-outline-offset-2"
            >
              <time :datetime="game.date" class="mb-1 block text-xs text-muted">{{ formatLeagueDate(game.date) }}{{ game.time ? ` · ${game.time} Uhr` : '' }}</time>
              <span v-for="side in (['home', 'away'] as const)" :key="side" class="flex justify-between gap-3 leading-6">
                <span class="min-w-0 wrap-anywhere" :class="{ 'font-semibold text-highlighted': game[side] === game.own }">{{ formatFixtureTeam(game[side], game) }}</span>
                <span v-if="points" class="tabular-nums" :class="{ 'font-semibold text-highlighted': own === side }">{{ points[side] }}</span>
              </span>
              <span v-if="game.result && !points" class="text-muted">{{ game.result }}</span>
            </ULink>
            <p v-if="opponent || !cards.length" class="flex flex-wrap items-baseline justify-between gap-x-2 px-3 py-2 text-sm">
              <span>{{ team.title }}</span>
              <span class="text-muted">{{ opponent ? `Vereinsduell mit ${opponent.title}` : bye ? 'Spielfrei' : 'Keine Daten' }}</span>
            </p>
          </UCard>
        </UPageGrid>
      </section>
    </div>
  </section>
</template>
