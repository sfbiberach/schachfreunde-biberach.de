<script setup lang="ts">
import type { ClubPulseResultWindow, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'

const props = defineProps<{
  window?: ClubPulseResultWindow
  layout: 'mobile' | 'desktop'
  partial?: boolean
}>()

const formatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})
const matches = computed(() => props.window?.matches ?? [])
const resultDays = computed(() => {
  const days = new Map<string, ClubPulseTeamMatch[]>()
  for (const entry of matches.value) {
    const date = entry.match.date
    if (!days.has(date)) {
      days.set(date, [])
    }
    days.get(date)?.push(entry)
  }
  return [...days].sort(([left], [right]) => left.localeCompare(right))
})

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
      v-if="layout === 'desktop'"
      class="type-functional grid gap-3"
      :class="{ '@[24rem]/club-pulse:grid-cols-2': matches.length > 1 }"
    >
      <li v-for="entry in matches" :key="`${entry.team.season}/${entry.match.id}`" class="min-w-0">
        <UPageCard
          :to="entry.team.path"
          :aria-label="matchLabel(entry)"
          variant="subtle"
          class="h-full"
          :ui="{ container: 'block p-3 sm:p-4' }"
        >
          <div class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm leading-5">
            <div class="min-w-0 wrap-anywhere">
              <p :class="entry.match.home === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.home) }}
              </p>
              <p :class="entry.match.away === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.away) }}
              </p>
            </div>
            <span class="font-semibold whitespace-nowrap text-highlighted tabular-nums" data-match-score>
              {{ matchScore(entry.match.result) }}
            </span>
          </div>
        </UPageCard>
      </li>
    </ul>
    <div v-else class="type-functional grid gap-3" :class="{ 'sm:grid-cols-2 sm:gap-x-6': resultDays.length > 1 }">
      <div v-for="[date, entries] in resultDays" :key="date" class="min-w-0">
        <h2 class="mb-1 text-sm font-semibold text-highlighted">
          <time :datetime="date">{{ formatter.format(new Date(`${date}T12:00:00Z`)) }}</time>
        </h2>
        <ul class="divide-y divide-default/70">
          <li v-for="entry in entries" :key="`${entry.team.season}/${entry.match.id}`" class="min-w-0">
            <ULink
              :to="entry.team.path"
              :prefetch="false"
              :aria-label="matchLabel(entry)"
              class="flex w-full min-w-0 items-center gap-1.5 rounded-sm px-1 py-1.5 text-xs leading-5 no-underline hover:bg-elevated/50 hover:no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              <span class="min-w-0 wrap-anywhere" :class="entry.match.home === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.home) }}
              </span>
              <span class="shrink-0 font-semibold whitespace-nowrap text-highlighted tabular-nums" data-match-score>
                {{ matchScore(entry.match.result) }}
              </span>
              <span class="min-w-0 wrap-anywhere" :class="entry.match.away === entry.team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(entry.match.away) }}
              </span>
            </ULink>
          </li>
        </ul>
      </div>
    </div>
    <p v-if="partial" class="mt-2 text-xs text-muted">
      Nicht alle Mannschaftsdaten sind derzeit verfügbar.
    </p>
  </section>
</template>
