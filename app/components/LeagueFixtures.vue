<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { formatFixtureTeam } from '../utils/clubWeek'

const props = defineProps<{ games: WeekFixture[], schedule: RouteLocationRaw }>()

// Fixtures arrive in chronological order. Keep the date and time once per start.
const rows = computed(() => props.games.map((game, index) => {
  const previous = props.games[index - 1]
  return {
    game,
    showStart: previous?.date !== game.date || previous.time !== game.time,
    score: splitLeagueScore(game.result),
    ownSide: ownScoreSide(game, game.own),
  }
}))
</script>

<template>
  <div class="py-2 text-sm">
    <ul class="space-y-3">
      <li v-for="({ game, showStart, score, ownSide }, index) in rows" :key="index">
        <time v-if="showStart" :datetime="game.date" class="mb-1 block text-xs text-muted">
          {{ formatLeagueDate(game.date) }}{{ game.time && game.time !== '00:00' ? ` · ${game.time} Uhr` : '' }}
        </time>
        <ULink
          :to="game.path"
          :prefetch="false"
          class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 rounded-sm tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <template v-for="side in (['home', 'away'] as const)" :key="side">
            <span class="wrap-anywhere" :class="{ 'font-semibold text-highlighted': game[side] === game.own }">
              {{ formatFixtureTeam(game[side], game) }}
            </span>
            <span class="text-end" :class="{ 'font-semibold text-highlighted': side === ownSide }">{{ score?.[side] }}</span>
          </template>
          <span v-if="game.result && !score" class="col-span-2">{{ game.result }}</span>
        </ULink>
      </li>
    </ul>
    <UButton :to="schedule" color="neutral" variant="link" size="sm" trailing-icon="i-lucide-arrow-right" class="mt-2 px-0">
      Zum Spielplan
    </UButton>
  </div>
</template>
