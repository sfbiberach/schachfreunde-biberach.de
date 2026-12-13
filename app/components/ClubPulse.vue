<script setup lang="ts">
import type { ClubPulseResponse, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'

interface TournamentHighlight {
  title: string
  description?: string
  date: string
  dateEnd?: string
  path: string
}

const props = defineProps<{
  pulse?: ClubPulseResponse | null
  teams: { title: string, path: string }[]
  tournament?: TournamentHighlight | null
  today: string
  refreshing?: boolean
  unavailable?: boolean
}>()

const calendarDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const upcomingMatch = computed(() => props.pulse?.upcomingMatches[0])
const cardUi = { container: 'block sm:p-4 lg:block' }

const tournamentCountdown = computed(() => {
  if (!props.tournament) {
    return
  }

  const today = new Date(`${props.today}T12:00:00Z`)
  const eventDate = new Date(`${props.tournament.date}T12:00:00Z`)
  const days = Math.max(0, Math.round((eventDate.getTime() - today.getTime()) / 86_400_000))

  if (days === 0) {
    return 'Heute'
  }
  if (days === 1) {
    return 'Morgen'
  }
  return `In ${days} Tagen`
})

function formatCalendarDate(date: string) {
  return calendarDateFormatter.format(new Date(`${date}T12:00:00Z`))
}

function formatTournamentRange(tournament: TournamentHighlight) {
  if (!tournament.dateEnd || tournament.dateEnd === tournament.date) {
    return formatCalendarDate(tournament.date)
  }

  return `${formatCalendarDate(tournament.date)} – ${formatCalendarDate(tournament.dateEnd)}`
}

function formatFixture(match: ClubPulseTeamMatch) {
  return `${match.match.home} – ${match.match.away}`
}
</script>

<template>
  <section
    class="type-functional club-pulse relative isolate overflow-hidden rounded-2xl border border-default p-4 sm:p-7"
    :class="{ 'standalone-mobile': $slots.results }"
    aria-labelledby="club-pulse-title"
    :aria-busy="refreshing"
  >
    <div class="pulse-sheen absolute inset-x-0 top-0 -z-10 h-px" aria-hidden="true" />
    <div class="pulse-corner-light" aria-hidden="true" />

    <header>
      <div class="flex items-center gap-2">
        <span class="pulse-dot relative flex size-2.5 rounded-full bg-primary" aria-hidden="true" />
        <p id="club-pulse-title" class="text-sm font-semibold tracking-wide text-highlighted">
          Club-Pulse
        </p>
      </div>
      <p class="mt-1 text-sm text-muted">
        Aktuell aus dem Vereinsleben
      </p>
    </header>

    <UPageCard
      v-if="tournament"
      :to="tournament.path"
      :aria-label="tournament.title"
      variant="ghost"
      :ui="cardUi"
      class="pulse-highlight pulse-tournament group mt-4 block min-w-0 rounded-xl border border-primary/20 bg-primary/8 transition hover:border-primary/40 hover:bg-primary/12 has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-offset-2 has-[>a:focus-visible]:outline-primary"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="min-w-0 text-xs font-semibold uppercase tracking-wide text-primary sm:tracking-widest">Nächstes Highlight</span>
        <UBadge color="primary" variant="subtle" class="shrink-0">
          {{ tournamentCountdown }}
        </UBadge>
      </div>
      <h2 class="type-featured mt-4 max-w-md text-2xl font-bold text-highlighted sm:mt-5 sm:text-3xl">
        {{ tournament.title }}
      </h2>
      <p class="mt-2 text-sm font-medium text-primary">
        {{ formatTournamentRange(tournament) }}
      </p>
      <p
        v-if="tournament.description"
        class="mt-3 max-w-lg text-sm leading-6 text-muted"
        :class="{ 'line-clamp-2': !$slots.results }"
      >
        {{ tournament.description }}
      </p>
      <span class="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-highlighted">
        Mehr erfahren
        <UIcon name="i-ph-arrow-right" class="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </UPageCard>

    <UPageCard
      v-else-if="upcomingMatch"
      :to="upcomingMatch.team.path"
      :aria-label="upcomingMatch.team.title"
      variant="ghost"
      :ui="cardUi"
      class="pulse-highlight group mt-4 block min-w-0 rounded-xl border border-primary/20 bg-primary/8 transition hover:border-primary/40 hover:bg-primary/12 has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-offset-2 has-[>a:focus-visible]:outline-primary"
    >
      <div class="flex items-center justify-between gap-2">
        <span class="min-w-0 text-xs font-semibold uppercase tracking-wide text-primary sm:tracking-widest">Nächster Mannschaftskampf</span>
        <UBadge color="primary" variant="subtle" class="shrink-0">
          {{ formatLeagueDate(upcomingMatch.match.date) }}
        </UBadge>
      </div>
      <h2 class="type-featured mt-5 text-xl font-bold text-highlighted">
        {{ upcomingMatch.team.title }}
      </h2>
      <p class="mt-2 text-sm leading-6 text-muted">
        {{ formatFixture(upcomingMatch) }}
      </p>
      <span class="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-highlighted">
        Zur Mannschaft
        <UIcon name="i-ph-arrow-right" class="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </span>
    </UPageCard>

    <slot name="results">
      <ClubPulseResults
        layout="desktop"
        :teams="teams"
        :week="pulse?.week"
        :pending="refreshing"
        :unavailable="unavailable"
        class="mt-5"
      />
    </slot>
  </section>
</template>

<style scoped>
.club-pulse {
  --pulse-wash: color-mix(in oklab, var(--ui-bg), var(--ui-primary) 14%);
  background-image: radial-gradient(
    ellipse 112% 82% at 64% -12%,
    var(--pulse-wash),
    color-mix(in oklab, var(--ui-bg), var(--pulse-wash) 60%) 32%,
    color-mix(in oklab, var(--ui-bg), var(--pulse-wash) 22%) 60%,
    var(--ui-bg) 100%
  );
}

:global(.dark) .club-pulse {
  --pulse-wash: color-mix(in oklab, var(--ui-bg), var(--ui-primary) 23%);
}

.pulse-sheen {
  background: linear-gradient(
    90deg,
    transparent 8%,
    color-mix(in oklab, var(--ui-primary) 30%, transparent) 70%,
    transparent 100%
  );
  opacity: 0.7;
}

.pulse-corner-light {
  position: absolute;
  top: -1px;
  right: -1px;
  z-index: -1;
  width: 48%;
  height: 44%;
  overflow: hidden;
  border-top-right-radius: inherit;
  pointer-events: none;
}

.pulse-corner-light::before,
.pulse-corner-light::after {
  position: absolute;
  top: 0;
  right: 0;
  background: color-mix(in oklab, var(--ui-primary) 58%, white 8%);
  content: '';
  filter: drop-shadow(0 0 0.35rem color-mix(in oklab, var(--ui-primary) 32%, transparent));
}

.pulse-corner-light::before {
  width: 100%;
  height: 1px;
  mask-image: linear-gradient(to left, black 0%, rgb(0 0 0 / 78%) 38%, transparent 100%);
}

.pulse-corner-light::after {
  width: 1px;
  height: 100%;
  mask-image: linear-gradient(to bottom, black 0%, rgb(0 0 0 / 72%) 42%, transparent 100%);
}

.pulse-dot::after {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: inherit;
  content: '';
  animation: pulse-ring 2.4s ease-out infinite;
}

/* The mobile layout shows the tournament link above the welcome title. */
@media (width < 64rem) {
  .standalone-mobile {
    overflow: visible;
    border: 0;
    border-radius: 0;
    padding: 0;
    background-image: none;
  }

  .standalone-mobile > :is(.pulse-sheen, .pulse-corner-light, header, .pulse-tournament) {
    display: none;
  }

  .standalone-mobile > .pulse-highlight {
    margin-top: 0;
  }
}

@keyframes pulse-ring {
  70%, 100% { opacity: 0; transform: scale(2.4); }
}

@media (prefers-reduced-motion: reduce) {
  .pulse-dot::after {
    animation: none;
  }
}
</style>
