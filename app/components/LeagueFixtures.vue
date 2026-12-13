<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'

defineProps<{ games: WeekFixture[], overview?: boolean }>()
function team(name: string, game: WeekFixture) {
  const label = name === game.own && game.path.startsWith('/mannschaften/mannschaft-jugend-')
    ? name.replace(/^SF HN-Biberach /u, 'Biberach Jugend ')
    : name
  return label.replace(/ (?=\d+$)/u, '\u00A0')
}
</script>

<template>
  <ul class="text-sm" :class="{ 'lg:grid lg:grid-cols-2': overview && games.length > 2, 'divide-y divide-default': !overview }">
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
          <span :class="{ 'font-semibold text-highlighted': game.home === game.own }">{{ team(game.home, game) }}</span> –
          <span :class="{ 'font-semibold text-highlighted': game.away === game.own }">{{ team(game.away, game) }}</span>
        </span>
        <strong v-if="game.result" class="shrink-0 text-highlighted tabular-nums">{{ game.result }}</strong>
      </ULink>
    </li>
  </ul>
</template>
