<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { filterScheduleWeek, formatFixtureTeam, formatMatchWeek, scheduleSelection, scheduleTeamQuery } from '../utils/clubWeek'

const props = defineProps<{
  schedule?: LeagueSchedule
  teams: { title: string, path: string }[]
  status: string
}>()
const route = useRoute()
const router = useRouter()
const weeks = computed(() => props.schedule?.weeks ?? [])
// The server selects the opening match week in Berlin, including breaks in play.
const start = computed(() => Math.max(0, weeks.value.findIndex(week => week.from === props.schedule?.start)))
const resetLabel = computed(() => {
  const schedule = props.schedule
  if (!schedule?.current || schedule.start === schedule.current) {
    return 'Aktuelle Woche'
  }
  return schedule.start < schedule.current ? 'Letzte Spielwoche' : 'Vorschau'
})
const paths = computed(() => props.teams.map(team => team.path))
const weekOptions = computed(() => weeks.value.map(week => ({ label: formatLeagueDate(week.from), value: week.from })))
const selected = computed(() => scheduleSelection(paths.value, route.query.team))
const all = computed(() => selected.value.length === paths.value.length)
const requested = computed(() => weeks.value.findIndex(week => week.from === route.query.week))
const index = computed(() => requested.value < 0 ? start.value : requested.value)
const week = computed(() => {
  const entry = weeks.value[index.value]
  return entry && filterScheduleWeek(entry, all.value ? undefined : selected.value)
})

function replace(filters: { week?: string, team?: string | string[] }) {
  return router.replace({ query: { ...route.query, ...filters }, hash: route.hash })
}

// Wait for the server's Berlin week range before normalizing a deep link.
watchEffect(() => {
  if (!props.schedule || route.path !== '/spielplan') {
    return
  }
  const invalidWeek = route.query.week !== undefined && requested.value < 0
  const team = scheduleTeamQuery(paths.value, selected.value)
  if (invalidWeek || (paths.value.length && JSON.stringify(team) !== JSON.stringify(route.query.team))) {
    void replace({ ...invalidWeek && { week: undefined }, team })
  }
})
const cards = computed(() => week.value?.fixtures?.map(game => ({
  game,
  points: splitLeagueScore(game.result),
  own: ownScoreSide(game, game.own),
})))
</script>

<template>
  <section class="space-y-4" aria-label="Spielwoche">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <USelect
          :model-value="week?.from"
          :items="weekOptions"
          :disabled="!week"
          aria-label="Spielwoche auswählen"
          placeholder="Spielwoche"
          class="max-w-full grow sm:w-56 sm:grow-0"
          :ui="{ value: 'whitespace-normal wrap-anywhere', itemLabel: 'whitespace-normal wrap-anywhere' }"
          @update:model-value="value => replace({ week: value })"
        />
        <UFieldGroup>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-chevron-left"
            aria-label="Vorherige Woche"
            :disabled="!index"
            @click="replace({ week: weeks[index - 1]?.from })"
          />
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-chevron-right"
            aria-label="Nächste Woche"
            :disabled="index >= weeks.length - 1"
            @click="replace({ week: weeks[index + 1]?.from })"
          />
        </UFieldGroup>
      </div>
      <TeamScheduleFilter
        :teams="teams"
        :model-value="selected"
        @update:model-value="value => replace({ team: scheduleTeamQuery(paths, value) })"
      />
    </div>
    <div class="flex min-h-36 flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" class="text-sm font-medium">
          <template v-if="week">
            <span class="sr-only">{{ formatMatchWeek(week) }}</span>
            <span v-if="!all && !selected.length" class="sr-only">Keine Mannschaft ausgewählt</span>
            <span v-else-if="week.fixtures?.length">{{ week.fixtures.length }} {{ week.fixtures.length === 1 ? 'Spiel' : 'Spiele' }}</span>
            <span v-else class="sr-only">{{ week.partial ? 'Spielplan unvollständig' : 'Keine Spiele in dieser Woche' }}</span>
          </template>
        </p>
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          :label="resetLabel"
          :ui="{ label: 'whitespace-normal wrap-anywhere' }"
          :disabled="index === start"
          @click="replace({ week: undefined })"
        />
      </div>
      <div>
        <template v-if="week">
          <p v-if="week.partial && week.fixtures?.length" class="mb-3 text-sm text-muted">
            Der Spielplan ist unvollständig.
          </p>
          <UPageGrid v-if="cards?.length" as="ul">
            <UCard
              v-for="{ game, points, own } in cards"
              :key="[game.path, game.date, game.time, game.home, game.away].join('|')"
              as="li"
              variant="outline"
              class="ring-inset"
              :ui="{ body: 'h-full p-0 sm:p-0' }"
            >
              <ULink
                :to="game.path"
                :prefetch="false"
                class="block h-full p-4 text-sm text-toned hover:bg-elevated focus-visible:-outline-offset-2"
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
          <UEmpty
            v-else-if="!all && !selected.length"
            variant="subtle"
            title="Keine Mannschaft ausgewählt"
            description="Wähle eine oder mehrere Mannschaften aus."
          />
          <UEmpty
            v-else-if="week.partial"
            variant="subtle"
            title="Spielplan unvollständig"
            description="Für diese Woche liegen keine verlässlichen Daten vor."
          />
          <UEmpty v-else variant="subtle" title="Keine Spiele in dieser Woche" />
        </template>
        <p v-else role="status" class="text-muted">
          {{ status === 'error' ? 'Spielplan derzeit nicht verfügbar.' : 'Spielplan wird geladen …' }}
        </p>
      </div>
    </div>
  </section>
</template>
