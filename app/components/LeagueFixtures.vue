<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { formatFixtureTeam } from '../utils/clubWeek'

defineProps<{ games: WeekFixture[], overview?: boolean }>()

function scoreParts(game: WeekFixture) {
  const side = ownScoreSide(game, game.own)
  const ownIndex = side === 'home' ? 0 : side === 'away' ? 2 : -1
  return game.result?.split(/(:)/u).map((text, index) => ({ text, own: index === ownIndex }))
}
</script>

<template>
  <ul class="text-sm" :class="{ 'divide-y divide-default': !overview }">
    <li v-for="(game, index) in games" :key="index">
      <ULink
        :to="game.path"
        :prefetch="false"
        class="flex gap-x-4 gap-y-1"
        :class="overview
          ? 'items-end px-4 py-2 hover:bg-elevated focus-visible:-outline-offset-2'
          : 'flex-wrap items-center justify-between py-3'"
      >
        <span class="min-w-0 wrap-anywhere" :class="{ 'flex-1': !overview && game.result }">
          <time :datetime="game.date" class="block text-xs text-muted">{{ formatLeagueDate(game.date) }}{{ game.time ? ` · ${game.time} Uhr` : '' }}</time>
          <span :class="{ 'font-semibold text-highlighted': game.home === game.own }">{{ formatFixtureTeam(game.home, game) }}</span> –
          <span :class="{ 'font-semibold text-highlighted': game.away === game.own }">{{ formatFixtureTeam(game.away, game) }}</span>
        </span>
        <span v-if="game.result" class="shrink-0 text-highlighted tabular-nums">
          <span v-for="(part, i) in scoreParts(game)" :key="i" :class="{ 'font-semibold': part.own }">{{ part.text }}</span>
        </span>
      </ULink>
    </li>
  </ul>
</template>
