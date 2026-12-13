<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'

defineProps<{ games: WeekFixture[], now: number }>()
function team(name: string, game: WeekFixture) {
  const label = name === game.own && game.path.startsWith('/mannschaften/mannschaft-jugend-')
    ? name.replace(/^SF HN-Biberach /u, 'Biberach Jugend ')
    : name
  return label.replace(/ (?=\d+$)/u, '\u00A0')
}
</script>

<template>
  <ul class="divide-y divide-default text-sm">
    <li v-for="(game, index) in games" :key="index">
      <ULink :to="game.path" :prefetch="false" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
        <span class="min-w-0 wrap-anywhere" :class="{ 'flex-1': game.result }">
          <time :datetime="game.date" class="block text-xs text-muted">{{ formatLeagueDate(game.date) }}{{ game.time ? ` · ${game.time} Uhr` : '' }}</time>
          <span :class="{ 'font-semibold text-highlighted': game.home === game.own }">{{ team(game.home, game) }}</span> –
          <span :class="{ 'font-semibold text-highlighted': game.away === game.own }">{{ team(game.away, game) }}</span>
        </span>
        <strong v-if="game.result" class="shrink-0 text-highlighted tabular-nums">{{ game.result }}</strong>
        <span v-else-if="leagueFixtureLabel(game, new Date(now)) === 'Ergebnis ausstehend'" class="text-muted">Ergebnis ausstehend</span>
      </ULink>
    </li>
  </ul>
</template>
