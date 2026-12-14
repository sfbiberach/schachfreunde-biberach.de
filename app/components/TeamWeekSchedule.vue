<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useElementSize, useWindowSize } from '@vueuse/core'
import { formatFixtureTeam, formatMatchWeek, formatScheduleMonday, scheduleAgenda, scheduleSelection, scheduleTeamQuery, scheduleWeekNumber } from '../utils/clubWeek'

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
const target = computed(() => requested.value?.from ?? props.schedule?.start)
const agenda = computed(() => {
  const filter = selected.value.length === paths.value.length ? undefined : selected.value
  return scheduleAgenda(weeks.value, filter, target.value).map(week => ({
    ...week,
    cards: week.fixtures?.map(game => ({
      game,
      points: splitLeagueScore(game.result),
      own: ownScoreSide(game, game.own),
    })),
  }))
})
const weekOptions = computed(() => agenda.value.map(week => ({ label: formatScheduleMonday(week.from), value: week.from })))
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

function restorePosition() {
  requestAnimationFrame(() => {
    if (!toolbar.value || !target.value) {
      return
    }
    const position = window.history.state?.schedulePosition
    if (position?.path === route.fullPath) {
      window.scrollTo({ top: position.top, behavior: 'instant' })
    }
    else {
      revealWeek(target.value)
    }
  })
}

onMounted(() => {
  if (target.value) {
    restorePosition()
  }
  else {
    watch(target, restorePosition, { once: true, flush: 'post' })
  }
})

watch(() => route.query.team, () => {
  if (target.value && router.currentRoute.value.path === '/spielplan') {
    revealWeek(target.value)
  }
}, { flush: 'post' })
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
        @update:model-value="value => replace({ team: scheduleTeamQuery(paths, value) })"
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

    <p v-if="!schedule" role="status" class="py-4 text-muted">
      {{ status === 'error' ? 'Spielplan derzeit nicht verfügbar.' : 'Spielplan wird geladen …' }}
    </p>
    <p v-else-if="!selected.length" role="status" class="py-4 text-muted">
      Keine Mannschaft ausgewählt.
    </p>
    <div v-else class="space-y-8 pt-4">
      <section v-for="week in agenda" :key="week.from" :aria-labelledby="`week-${week.from}`" class="space-y-3">
        <h2
          :id="`week-${week.from}`"
          tabindex="-1"
          class="type-functional w-fit scroll-mt-(--week-offset) text-lg font-semibold text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span class="me-1 text-sm font-medium text-muted">KW {{ scheduleWeekNumber(week.from) }}</span>
          {{ formatMatchWeek(week) }}
        </h2>
        <p v-if="week.partial" class="text-sm text-muted">
          {{ week.cards?.length ? 'Der Spielplan ist unvollständig.' : 'Für diese Woche liegen keine verlässlichen Daten vor.' }}
        </p>
        <p v-else-if="!week.cards?.length" class="text-sm text-muted">
          Keine Spiele in dieser Woche.
        </p>
        <UPageGrid v-if="week.cards?.length" as="ul">
          <UCard
            v-for="{ game, points, own } in week.cards"
            :key="[game.path, game.date, game.time, game.home, game.away].join('|')"
            as="li"
            variant="outline"
            class="ring-inset"
            :ui="{ body: 'h-full p-0 sm:p-0' }"
          >
            <ULink
              :to="game.path"
              :prefetch="false"
              class="block h-full scroll-mt-(--week-offset) p-4 text-sm text-toned hover:bg-elevated focus-visible:-outline-offset-2"
            >
              <time :datetime="game.date" class="mb-2 block text-xs text-muted">{{ formatLeagueDate(game.date) }}{{ game.time ? ` · ${game.time} Uhr` : '' }}</time>
              <span v-for="side in (['home', 'away'] as const)" :key="side" class="flex justify-between gap-3 leading-6">
                <span class="min-w-0 wrap-anywhere" :class="{ 'font-semibold text-highlighted': game[side] === game.own }">{{ formatFixtureTeam(game[side], game) }}</span>
                <span v-if="points" class="tabular-nums" :class="{ 'font-semibold text-highlighted': own === side }">{{ points[side] }}</span>
              </span>
              <span v-if="game.result && !points" class="text-muted">{{ game.result }}</span>
            </ULink>
          </UCard>
        </UPageGrid>
      </section>
    </div>
  </section>
</template>
