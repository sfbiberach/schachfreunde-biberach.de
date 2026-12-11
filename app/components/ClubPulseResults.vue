<script setup lang="ts">
import type { ClubPulseResultWindow, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'

const props = defineProps<{
  window?: ClubPulseResultWindow
  layout: 'mobile' | 'desktop'
  partial?: boolean
  pending?: boolean
  unavailable?: boolean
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
  <section
    :id="`${layout}-match-results`"
    :aria-busy="pending"
    :aria-label="layout === 'desktop' ? 'Spielergebnisse' : undefined"
    :aria-labelledby="layout === 'mobile' ? 'mobile-match-results-title' : undefined"
  >
    <h2 v-if="layout === 'mobile'" id="mobile-match-results-title" class="type-section mb-4 text-2xl font-semibold text-highlighted">
      Ligaergebnisse
    </h2>
    <div
      class="league-results-slot overflow-y-auto"
      :class="layout === 'mobile' ? 'league-results-slot--mobile' : 'league-results-slot--desktop'"
    >
      <ul
        v-if="matches.length"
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
            class="h-full ring-inset -outline-offset-3"
            :ui="{ container: layout === 'mobile' ? 'block p-2.5 sm:p-3' : 'block p-3 sm:p-4' }"
          >
            <div
              class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-baseline"
              :class="layout === 'mobile' ? 'gap-x-2 text-xs leading-4 sm:text-sm sm:leading-5' : 'gap-x-3 text-sm leading-5'"
            >
              <template v-for="(name, side) in [entry.match.home, entry.match.away]" :key="side">
                <p
                  class="min-w-0 wrap-anywhere"
                  :class="[
                    entry.sides ? 'col-start-1' : 'col-start-1 col-span-2',
                    name === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned',
                  ]"
                >
                  {{ displayTeam(name) }}
                </p>
                <span
                  v-if="entry.sides"
                  class="col-start-2 text-end whitespace-nowrap tabular-nums"
                  :class="name === entry.team.name ? 'font-bold text-highlighted' : 'text-toned'"
                  data-match-score
                >
                  {{ entry.sides[side] }}
                </span>
              </template>
              <span v-if="!entry.sides && entry.score" class="col-span-2 text-toned tabular-nums">
                {{ entry.score }}
              </span>
            </div>
          </UPageCard>
        </li>
      </ul>
      <p v-if="partial" class="mt-2 text-xs text-muted">
        Nicht alle Mannschaftsdaten sind derzeit verfügbar.
      </p>
      <div
        v-if="!matches.length && pending"
        class="grid grid-cols-2 gap-2 sm:gap-3"
        aria-hidden="true"
      >
        <div v-for="card in 4" :key="card" class="league-results-placeholder rounded-lg bg-elevated/45" />
      </div>
      <p v-else-if="!matches.length" class="text-sm text-muted">
        {{ unavailable ? 'Ligaergebnisse sind derzeit nicht verfügbar.' : 'Noch keine Ligaergebnisse verfügbar.' }}
      </p>
    </div>
  </section>
</template>

<style scoped>
/* The home page is prerendered. Keep the same slot before hydration, when
   the live request settles, and when a longer match window needs scrolling. */
.league-results-slot {
  scrollbar-width: thin;
}

.league-results-slot--mobile {
  block-size: 8.5rem;
}

.league-results-slot--desktop {
  block-size: 12.5rem;
}

.league-results-placeholder {
  block-size: 3.25rem;
}

.league-results-slot--desktop .league-results-placeholder {
  block-size: 4.5rem;
}

@container club-pulse (min-width: 32rem) {
  .league-results-slot--desktop {
    block-size: 10.25rem;
  }
}

@media (min-width: 40rem) {
  .league-results-slot--mobile {
    block-size: 10.75rem;
  }

  .league-results-slot--mobile .league-results-placeholder {
    block-size: 4.125rem;
  }
}
</style>
