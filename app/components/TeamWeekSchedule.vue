<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useMediaQuery } from '@vueuse/core'
import { formatFixtureTeam, formatMatchWeek } from '../utils/clubWeek'

const props = defineProps<{ schedule?: LeagueSchedule, status: string }>()
const desktop = useMediaQuery('(min-width: 64rem)', { ssrWidth: 0 })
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
const index = ref(0)
watch(() => props.schedule, () => {
  index.value = start.value
}, { immediate: true })
const week = computed(() => weeks.value[index.value])
const cards = computed(() => week.value?.fixtures?.map(game => ({
  game,
  points: splitLeagueScore(game.result),
  own: ownScoreSide(game, game.own),
})))
</script>

<template>
  <section class="space-y-3 first:mb-6 lg:max-w-3xl" aria-labelledby="schedule-title">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="schedule-title" class="type-functional text-2xl font-semibold text-highlighted">
        Spielplan
      </h2>
      <div class="flex flex-wrap items-center gap-1">
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          :label="resetLabel"
          :aria-disabled="index === start"
          @click="index = start"
        />
        <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-chevron-left" aria-label="Vorherige Woche" :disabled="!index" @click="index--" />
        <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-chevron-right" aria-label="Nächste Woche" :disabled="index >= weeks.length - 1" @click="index++" />
      </div>
    </div>
    <!-- Reserve the usual opening week while loading. Longer weeks grow with the page. -->
    <div class="@container flex min-h-40 flex-col gap-3 lg:min-h-36">
      <p aria-live="polite" class="min-h-5 text-sm font-medium">
        <template v-if="week">
          {{ formatMatchWeek(week) }}
          <span v-if="week.fixtures?.length" class="text-muted">· {{ week.fixtures.length }} {{ week.fixtures.length === 1 ? 'Spiel' : 'Spiele' }}</span>
        </template>
      </p>
      <div>
        <template v-if="week">
          <p v-if="week.partial && week.fixtures?.length" class="mb-3 text-sm text-muted">
            Der Spielplan ist unvollständig.
          </p>
          <ul v-if="desktop && cards?.length" class="grid gap-x-4 gap-y-2 @2xl:grid-cols-2">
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
          </ul>
          <UCard v-else-if="week.fixtures?.length" variant="subtle" class="ring-inset" :ui="{ body: 'p-0 sm:p-0' }">
            <LeagueFixtures :games="week.fixtures" overview />
          </UCard>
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
