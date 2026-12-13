<script setup lang="ts">
import type { ClubPulseResponse } from '~~/shared/types/clubPulse'

const props = defineProps<{
  teams: { title: string, path: string }[]
  week?: ClubPulseResponse['week']
  now: number
  layout: 'mobile' | 'desktop'
  pending?: boolean
  unavailable?: boolean
}>()

const dates = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const weekLabel = computed(() => {
  const week = props.unavailable ? undefined : props.week
  if (!week) {
    return
  }
  const range = dates.formatRange(new Date(week.from), new Date(week.to))
  return `${week.previous ? 'Letzte Spielwoche' : week.preview ? 'Vorschau' : 'Spielwoche'} · ${range}`
})

const cards = computed(() => props.teams.map((team) => {
  const entry = props.unavailable ? undefined : props.week?.teams[team.path]
  const match = entry?.match
  const score = matchScore(match?.result)
  const sides = score?.split(/\s*:\s*/u)
  const status = entry === null ? 'Spielfrei' : 'Keine Daten'
  const pending = !props.week && props.pending
  const fixture = match && !score ? leagueFixtureLabel(match, new Date(props.now)) : undefined
  const extra = entry && entry.count > 1 ? `+${entry.count - 1} weitere` : undefined
  const label = match
    ? [team.title, match.home, score, match.away, fixture, extra].filter(Boolean).join(' · ')
    : `${team.title}: ${pending ? 'Wird geladen' : status}`
  const youth = team.path.startsWith('/mannschaften/mannschaft-jugend-')
  return { team, youth, name: entry?.name, match, score, sides: sides?.length === 2 ? sides : undefined, status, pending, label, fixture, extra }
}))

function displayTeam(name: string, youth: boolean) {
  const label = props.layout === 'mobile' ? name.replace(/^SF HN-Biberach(?=\s|$)/u, 'Biberach') : name
  return label.replace(/ (?=\d+$)/u, youth ? ' Jugend\u00A0' : '\u00A0')
}

function matchScore(result?: string) {
  return result?.replace(/([,.]0)(?=\s*:|\s*$)/gu, '')
}
</script>

<template>
  <section
    :id="`${layout}-match-results`"
    :aria-busy="pending"
    :aria-label="layout === 'desktop' ? 'Spielergebnisse' : undefined"
    :aria-labelledby="layout === 'mobile' ? 'mobile-match-results-title' : undefined"
  >
    <h2 v-if="layout === 'mobile'" id="mobile-match-results-title" class="type-section mb-2 text-2xl font-semibold text-highlighted">
      Ligaergebnisse
    </h2>
    <p class="mb-2 min-h-lh text-sm text-muted">
      {{ weekLabel }}
    </p>
    <ul class="type-functional grid grid-cols-2 overflow-hidden rounded-xl bg-elevated/50 text-xs sm:text-sm">
      <li
        v-for="entry in cards"
        :key="entry.team.path"
        class="grid min-w-0 border-muted even:border-s nth-[n+3]:border-t"
      >
        <ULink
          :to="entry.team.path"
          :aria-label="entry.label"
          class="box-content grid min-h-[3lh] min-w-0 grid-cols-[minmax(0,1fr)_auto] content-center items-baseline gap-x-2 rounded-none px-2 py-1.5 wrap-anywhere hover:bg-elevated focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-3"
        >
          <template v-if="entry.match">
            <template v-for="(name, side) in [entry.match.home, entry.match.away]" :key="side">
              <span
                class="min-w-0 wrap-anywhere"
                :class="[
                  entry.sides ? 'col-start-1' : 'col-start-1 col-span-2',
                  name === entry.name ? 'font-semibold text-highlighted' : 'text-toned',
                ]"
              >
                {{ displayTeam(name, entry.youth && name === entry.name) }}
              </span>
              <span
                v-if="entry.sides"
                class="col-start-2 text-end whitespace-nowrap tabular-nums"
                :class="name === entry.name ? 'font-bold text-highlighted' : 'text-toned'"
                data-match-score
              >
                {{ entry.sides[side] }}
              </span>
            </template>
            <span v-if="entry.fixture || entry.extra" class="col-span-2 text-muted">
              {{ entry.fixture || entry.extra }}
            </span>
            <span v-if="!entry.sides && entry.score" class="col-span-2 text-toned tabular-nums">
              {{ entry.score }}
            </span>
          </template>
          <template v-else-if="entry.pending">
            <USkeleton class="col-span-2 h-lh w-4/5" />
            <USkeleton class="col-span-2 h-lh w-2/3" />
          </template>
          <template v-else>
            <span class="col-span-2 font-medium text-toned">
              {{ entry.team.title }}
            </span>
            <span class="col-span-2 text-muted">
              {{ entry.status }}
            </span>
          </template>
        </ULink>
      </li>
    </ul>
  </section>
</template>
