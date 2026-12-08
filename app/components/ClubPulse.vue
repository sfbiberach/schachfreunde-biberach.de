<script setup lang="ts">
import type { ClubPulseResponse, ClubPulseTeamMatch } from '~~/shared/types/clubPulse'
import type { NextTraining } from '~~/shared/types/training'

interface TournamentHighlight {
  title: string
  description?: string
  date: string
  dateEnd?: string
  path: string
}

const props = defineProps<{
  pulse?: ClubPulseResponse | null
  tournament?: TournamentHighlight | null
  training?: NextTraining | null
  today: string
  refreshing?: boolean
  pending?: boolean
  confirmedEmpty?: boolean
}>()

const calendarDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const trainingDateFormatter = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

const recentMatch = computed(() => props.pulse?.recentMatches[0])
const showResultSkeleton = useDelayedPending(() => !!props.pending && !recentMatch.value)
const recentScore = computed(() => splitLeagueScore(recentMatch.value?.match.result))
const upcomingMatch = computed(() => props.pulse?.upcomingMatches[0])
const cardUi = { container: 'block sm:p-4 lg:block' }

const outcome = computed(() => {
  if (!recentMatch.value || !recentScore.value) {
    return
  }
  return getMatchOutcome(recentMatch.value.match, recentMatch.value.team.name)
})

const outcomeLabel = computed(() => {
  if (outcome.value === 'win') {
    return 'Sieg'
  }
  if (outcome.value === 'draw') {
    return 'Remis'
  }
  if (outcome.value === 'loss') {
    return 'Niederlage'
  }
  return 'Ergebnis'
})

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

function formatTrainingDate(date: string) {
  return trainingDateFormatter.format(new Date(`${date}T12:00:00Z`))
}
</script>

<template>
  <section
    class="type-functional club-pulse @container/club-pulse relative isolate min-h-116 overflow-hidden rounded-2xl border border-default p-4 shadow-2xl shadow-primary-950/10 sm:p-7"
    aria-labelledby="club-pulse-title"
    :aria-busy="refreshing"
  >
    <div class="pulse-glow absolute -right-56 -top-64 -z-10 size-[38rem] rounded-full" aria-hidden="true" />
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
      class="group mt-6 block min-w-0 rounded-xl border border-primary/20 bg-primary/8 transition hover:border-primary/40 hover:bg-primary/12 has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-offset-2 has-[>a:focus-visible]:outline-primary sm:mt-8"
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
      <p v-if="tournament.description" class="mt-3 line-clamp-2 max-w-lg text-sm leading-6 text-muted">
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
      class="group mt-6 block min-w-0 rounded-xl border border-primary/20 bg-primary/8 transition hover:border-primary/40 hover:bg-primary/12 has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-offset-2 has-[>a:focus-visible]:outline-primary sm:mt-8"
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

    <UPageCard v-else variant="ghost" :ui="cardUi" class="mt-8 rounded-xl border border-primary/20 bg-primary/8">
      <span class="text-xs font-semibold uppercase tracking-widest text-primary">Nächster Trainingsabend</span>
      <h2 class="type-featured mt-5 text-2xl font-bold text-highlighted sm:text-3xl">
        {{ training ? formatTrainingDate(training.date) : 'Freitag ist Schachabend.' }}
      </h2>
      <p class="mt-3 max-w-lg text-sm leading-6 text-muted">
        Kinder und Jugendliche starten um {{ training?.youthTime || '18:00' }} Uhr, Erwachsene um {{ training?.adultTime || '20:15' }} Uhr. Zum Kennenlernen kannst du einfach vorbeikommen.
      </p>
      <p v-if="training?.notice" class="mt-3 text-sm font-medium text-primary">
        {{ training.notice }}
      </p>
      <UButton to="/#training" color="neutral" variant="link" trailing-icon="i-ph-arrow-right" class="mt-4 px-0">
        Termine & Trainingszeiten
      </UButton>
    </UPageCard>

    <div class="mt-4 grid min-w-0 gap-4 @[32rem]/club-pulse:grid-cols-2 @[32rem]/club-pulse:gap-3">
      <UPageCard
        to="/#training"
        variant="subtle"
        aria-label="Nächstes Training"
        :ui="cardUi"
        class="min-w-0 border-x border-transparent wrap-anywhere"
      >
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-clock-duotone" class="size-4 text-primary" aria-hidden="true" />
          Nächstes Training
        </div>
        <p class="mt-3 font-semibold text-highlighted">
          {{ training ? formatTrainingDate(training.date) : 'Freitag' }}
        </p>
        <p class="mt-1 text-sm text-muted">
          {{ training?.youthTime || '18:00' }} / {{ training?.adultTime || '20:15' }} Uhr
        </p>
        <p v-if="training?.notice" class="mt-2 text-xs font-medium text-primary">
          {{ training.notice }}
        </p>
      </UPageCard>

      <UPageCard
        v-if="recentMatch"
        :to="recentMatch.team.path"
        variant="subtle"
        aria-label="Letztes Ergebnis"
        :ui="cardUi"
        class="min-h-32 min-w-0 border-x border-transparent wrap-anywhere"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
            <UIcon name="i-ph-chart-line-up-duotone" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span class="min-w-0">Letztes Ergebnis</span>
          </span>
          <UBadge color="neutral" variant="subtle" size="sm" class="shrink-0 whitespace-nowrap">
            {{ outcomeLabel }}
          </UBadge>
        </div>
        <table v-if="recentScore" class="mt-3 w-full text-sm">
          <thead class="sr-only">
            <tr>
              <th scope="col">
                Mannschaft
              </th>
              <th scope="col">
                Punkte
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="side in (['home', 'away'] as const)" :key="side">
              <th
                scope="row"
                class="py-0.5 pe-3 text-start"
                :class="recentMatch.match[side] === recentMatch.team.name ? 'font-semibold text-highlighted' : 'font-normal text-muted'"
              >
                {{ recentMatch.match[side] }}
                <span v-if="recentMatch.match[side] === recentMatch.team.name" class="sr-only"> (Vereinsmannschaft)</span>
              </th>
              <td class="w-px py-0.5 text-end font-semibold whitespace-nowrap text-highlighted tabular-nums">
                {{ recentScore[side] }}
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="mt-3 space-y-1 text-sm">
          <p class="font-semibold text-highlighted">
            {{ recentMatch.team.title }}
          </p>
          <p class="text-muted">
            {{ formatFixture(recentMatch) }}
          </p>
          <p v-if="recentMatch.match.result" class="font-semibold text-highlighted">
            {{ recentMatch.match.result }}
          </p>
        </div>
      </UPageCard>

      <UPageCard
        v-else-if="confirmedEmpty && !refreshing"
        to="/mannschaften"
        variant="subtle"
        aria-label="Mannschaften"
        :ui="cardUi"
        class="min-h-32 min-w-0 border-x border-transparent wrap-anywhere"
      >
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-users-three-duotone" class="size-4 text-primary" aria-hidden="true" />
          Mannschaften
        </div>
        <p class="mt-3 font-semibold text-highlighted">
          {{ pulse?.configuredTeams }} Teams im Spielbetrieb
        </p>
        <p class="mt-1 text-sm text-muted">
          Erwachsene und Jugend
        </p>
      </UPageCard>

      <UPageCard
        v-else
        variant="subtle"
        :ui="cardUi"
        class="min-h-32 min-w-0 border-x border-transparent"
      >
        <div class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-chart-line-up-duotone" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          Letztes Ergebnis
        </div>
        <USkeleton v-if="showResultSkeleton" class="mt-3 h-5 w-36 max-w-full motion-reduce:animate-none" aria-hidden="true" />
        <p v-else-if="!refreshing" role="status" class="mt-3 text-sm text-muted">
          Ergebnisse derzeit nicht verfügbar.
        </p>
      </UPageCard>
    </div>
  </section>
</template>

<style scoped>
.club-pulse {
  background-image:
    linear-gradient(
      145deg,
      color-mix(in oklab, var(--ui-bg) 91%, var(--ui-primary) 9%) 0%,
      color-mix(in oklab, var(--ui-bg) 97%, var(--ui-primary) 3%) 38%,
      var(--ui-bg) 76%
    );
}

.pulse-glow {
  background: radial-gradient(
    circle,
    color-mix(in oklab, var(--ui-primary) 18%, transparent) 0%,
    color-mix(in oklab, var(--ui-primary) 11%, transparent) 28%,
    color-mix(in oklab, var(--ui-primary) 5%, transparent) 52%,
    color-mix(in oklab, var(--ui-primary) 1.5%, transparent) 74%,
    transparent 100%
  );
  filter: blur(18px);
  opacity: 0.82;
  animation: pulse-drift 12s ease-in-out infinite alternate;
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
  background: radial-gradient(
    ellipse at 100% 0%,
    color-mix(in oklab, var(--ui-primary) 13%, transparent) 0%,
    color-mix(in oklab, var(--ui-primary) 6%, transparent) 34%,
    transparent 72%
  );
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

@keyframes pulse-drift {
  to { transform: translate(-1.25rem, 1.5rem) scale(1.04); }
}

@keyframes pulse-ring {
  70%, 100% { opacity: 0; transform: scale(2.4); }
}

@media (prefers-reduced-motion: reduce) {
  .pulse-glow,
  .pulse-dot::after {
    animation: none;
  }
}
</style>
