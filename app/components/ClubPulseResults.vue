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
const resultDays = computed(() => {
  const days = new Map<string, ClubPulseTeamMatch[]>()
  for (const entry of props.window?.matches ?? []) {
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
</script>

<template>
  <section v-if="resultDays.length" :id="`${layout}-match-results`" aria-label="Spielergebnisse">
    <div
      class="type-functional grid gap-3"
      :class="resultDays.length > 1 && (layout === 'desktop'
        ? '@[27rem]/club-pulse:grid-cols-2 @[27rem]/club-pulse:gap-x-5'
        : 'sm:grid-cols-2 sm:gap-x-6')"
    >
      <div v-for="[date, entries] in resultDays" :key="date" class="min-w-0">
        <h2 class="mb-1 text-sm font-semibold text-highlighted">
          <time :datetime="date">{{ formatter.format(new Date(`${date}T12:00:00Z`)) }}</time>
        </h2>
        <ul class="divide-y divide-default/70">
          <li v-for="{ match, team } in entries" :key="`${team.season}/${match.id}`" class="min-w-0">
            <ULink
              :to="team.path"
              :prefetch="false"
              :aria-label="`${match.home} ${matchScore(match.result)} ${match.away}`"
              class="flex w-full min-w-0 items-center gap-1.5 rounded-sm px-1 py-1.5 text-xs leading-5 no-underline hover:bg-elevated/50 hover:no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              <span class="min-w-0 wrap-anywhere" :class="match.home === team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(match.home) }}
              </span>
              <UBadge color="neutral" variant="subtle" size="sm" class="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                {{ matchScore(match.result) }}
              </UBadge>
              <span class="min-w-0 wrap-anywhere" :class="match.away === team.name ? 'font-semibold text-highlighted' : 'text-toned'">
                {{ displayTeam(match.away) }}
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
