<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { formatFixtureTeam } from '../utils/clubWeek'

const props = defineProps<{ games: WeekFixture[], archive?: string, stacked?: boolean, singleDay?: boolean }>()
const cards = computed(() => props.games.map(game => ({
  game,
  points: splitLeagueScore(game.result),
  own: ownScoreSide(game, game.own),
})))
</script>

<template>
  <ul class="grid gap-3" :class="{ 'sm:grid-cols-2 lg:grid-cols-3': !stacked }">
    <UCard
      v-for="{ game, own, points } in cards"
      :key="[game.path, game.date, game.time, game.home, game.away].join('|')"
      as="li"
      variant="subtle"
      class="min-w-0 ring-inset"
      :ui="{ body: 'h-full p-0 sm:p-0' }"
    >
      <ULink
        :to="archive ? { path: game.path, query: { saison: archive.replace('/', '-') } } : game.path"
        :prefetch="false"
        class="flex h-full flex-col rounded-lg p-4 text-sm text-toned hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span v-for="side in (['home', 'away'] as const)" :key="side" class="flex justify-between gap-3 leading-6">
          <span class="min-w-0 wrap-anywhere" :class="{ 'font-semibold text-highlighted': game[side] === game.own }">
            <span class="sr-only">{{ side === 'home' ? 'Heim' : 'Gast' }}</span>
            {{ formatFixtureTeam(game[side], game) }}
          </span>
          <span v-if="points" class="tabular-nums" :class="{ 'font-semibold text-highlighted': own === side }">{{ points[side] }}</span>
        </span>
        <span v-if="game.result && !points" class="text-muted">{{ game.result }}</span>
        <span class="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3 text-xs text-muted">
          <time v-if="!singleDay || game.time" :datetime="game.date">
            <template v-if="!singleDay">{{ formatLeagueDate(game.date) }}{{ game.time ? ' · ' : '' }}</template>{{ game.time ? `${game.time} Uhr` : '' }}
          </time>
          <span class="inline-flex items-center gap-1">Zur Mannschaft <UIcon name="i-lucide-arrow-right" aria-hidden="true" /></span>
        </span>
      </ULink>
    </UCard>
  </ul>
</template>
