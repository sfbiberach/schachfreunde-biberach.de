<script setup lang="ts">
import type { ClubPulseResultWindow, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'

const props = defineProps<{
  window?: ClubPulseResultWindow
  layout: 'mobile' | 'desktop'
  partial?: boolean
}>()

const matches = computed(() => (props.window?.matches ?? []).map((entry) => {
  const score = matchScore(entry.match.result)
  const sides = score?.split(/\s*:\s*/u)
  return { ...entry, score, sides: sides?.length === 2 ? sides : undefined }
}))

function displayTeam(name: string) {
  const label = props.layout === 'mobile' ? name.replace(/^SF HN-Biberach(?=\s|$)/u, 'Biberach') : name
  return label.replace(/ (?=\d+$)/u, '\u00A0')
}

function matchScore(result?: string) {
  return result?.replace(/([,.]0)(?=\s*:|\s*$)/gu, '')
}

function matchLabel({ match }: ClubPulseTeamMatch) {
  return `${match.home} ${matchScore(match.result)} ${match.away}`
}
</script>

<template>
  <section v-if="matches.length" :id="`${layout}-match-results`" aria-label="Spielergebnisse">
    <ul
      class="type-functional grid"
      :class="layout === 'mobile'
        ? ['gap-2 sm:gap-3', { 'grid-cols-2': matches.length > 1 }]
        : ['gap-3', { '@[24rem]/club-pulse:grid-cols-2': matches.length > 1 }]"
    >
      <li v-for="entry in matches" :key="`${entry.team.season}/${entry.match.id}`" class="min-w-0">
        <UPageCard
          :to="entry.team.path"
          :aria-label="matchLabel(entry)"
          variant="subtle"
          class="h-full"
          :ui="{ container: layout === 'mobile' ? 'block p-2.5 sm:p-3' : 'block p-3 sm:p-4' }"
        >
          <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center" :class="layout === 'mobile' ? 'gap-2 text-xs leading-4 sm:text-sm sm:leading-5' : 'gap-3 text-sm leading-5'">
            <div class="min-w-0 wrap-anywhere">
              <p :class="entry.match.home === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.home) }}
              </p>
              <p :class="entry.match.away === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.away) }}
              </p>
            </div>
            <span class="inline-flex whitespace-nowrap text-toned tabular-nums" data-match-score>
              <template v-if="entry.sides">
                <span :class="{ 'font-bold text-highlighted': entry.match.home === entry.team.name }">{{ entry.sides[0] }}</span>
                <span>:</span>
                <span :class="{ 'font-bold text-highlighted': entry.match.away === entry.team.name }">{{ entry.sides[1] }}</span>
              </template>
              <template v-else>
                {{ entry.score }}
              </template>
            </span>
          </div>
        </UPageCard>
      </li>
    </ul>
    <p v-if="partial" class="mt-2 text-xs text-muted">
      Nicht alle Mannschaftsdaten sind derzeit verfügbar.
    </p>
  </section>
</template>
