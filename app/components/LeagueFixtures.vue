<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'

const props = defineProps<{ games: WeekFixture[], overview?: boolean }>()
const singleRow = computed(() => props.overview && props.games.length <= 2)

function scoreParts(game: WeekFixture) {
  const side = ownScoreSide(game, game.own)
  const ownIndex = side === 'home' ? 0 : side === 'away' ? 2 : -1
  return game.result?.split(/(:)/u).map((text, index) => ({ text, own: index === ownIndex }))
}

function team(name: string, game: WeekFixture) {
  const label = name === game.own && game.path.startsWith('/mannschaften/mannschaft-jugend-')
    ? name.replace(/^SF HN-Biberach /u, 'Biberach Jugend ')
    : name
  return label.replace(/ (?=\d+$)/u, '\u00A0')
}
</script>

<template>
  <ul class="text-sm" :class="{ '@4xl:grid @4xl:grid-cols-2': overview && games.length > 1, 'divide-y divide-default': !overview }">
    <li v-for="(game, index) in games" :key="index">
      <ULink
        :to="game.path"
        :prefetch="false"
        class="flex gap-x-4 gap-y-1"
        :class="[
          overview ? 'items-end px-4 py-2 hover:bg-elevated focus-visible:-outline-offset-2 @4xl:items-start' : 'flex-wrap items-center justify-between py-3',
          singleRow && '@4xl:p-6 @4xl:text-base',
        ]"
      >
        <span class="min-w-0 wrap-anywhere" :class="{ 'flex-1': !overview && game.result, '@4xl:basis-72': overview && game.result }">
          <time :datetime="game.date" class="block text-xs text-muted" :class="{ '@4xl:mb-1 @4xl:text-sm': singleRow }">{{ formatLeagueDate(game.date) }}{{ game.time ? ` · ${game.time} Uhr` : '' }}</time>
          <span :class="{ 'font-semibold text-highlighted': game.home === game.own }">{{ team(game.home, game) }}</span> –
          <span :class="{ 'font-semibold text-highlighted': game.away === game.own }">{{ team(game.away, game) }}</span>
        </span>
        <span v-if="game.result" class="shrink-0 text-highlighted tabular-nums" :class="overview && (singleRow ? '@4xl:mt-6' : '@4xl:mt-4')">
          <span v-for="(part, i) in scoreParts(game)" :key="i" :class="{ 'font-semibold': part.own }">{{ part.text }}</span>
        </span>
      </ULink>
    </li>
  </ul>
</template>
