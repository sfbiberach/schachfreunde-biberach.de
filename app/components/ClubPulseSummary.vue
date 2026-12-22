<script setup lang="ts">
import type { ClubPulseWeek } from '~~/shared/types/clubPulse'
import type { HomeCalendarEvent, HomeCalendarPreview } from '~~/shared/types/homeCalendar'
import type { TrainingSchedule } from '~~/shared/types/training'
import { displayedCalendarAge } from '../../shared/constants/homeCalendar'
import { nextClubTraining, pulseMatchDay } from '../utils/clubWeek'

const props = defineProps<{
  week?: ClubPulseWeek
  pending: boolean
  now: number
  regular?: TrainingSchedule
  calendar?: Pick<HomeCalendarPreview, 'fetchedAt' | 'stale'> & {
    events: Pick<HomeCalendarEvent, 'title' | 'start' | 'allDay'>[]
  }
}>()
const emit = defineEmits<{ training: [event: MouseEvent] }>()
const showLoading = useDelayedPending(() => props.pending && !props.week)
const games = computed(() => props.week?.fixtures ?? [])
const matchDay = computed(() => pulseMatchDay(games.value, getBerlinDateKey(new Date(props.now))))
const age = computed(() => props.calendar && displayedCalendarAge(props.calendar, props.now))
const training = computed(() => age.value === 'fresh' && props.calendar ? nextClubTraining(props.calendar.events, props.now) : undefined)
const cardUi = { container: 'block min-w-0 sm:p-4 lg:block' }
const day = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Berlin',
})
</script>

<template>
  <div class="@container/club-pulse">
    <div class="grid min-w-0 gap-4 @[32rem]/club-pulse:grid-cols-2 @[32rem]/club-pulse:gap-3">
      <UPageCard
        to="#training"
        external
        variant="subtle"
        aria-label="Training und Termine"
        :ui="cardUi"
        class="min-w-0 border-x border-transparent wrap-anywhere"
        @click="emit('training', $event)"
      >
        <h2 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-clock-duotone" class="size-4 text-primary" aria-hidden="true" />
          {{ training ? 'Nächstes Training' : 'Reguläres Training' }}
        </h2>
        <template v-if="training">
          <p class="mt-3 font-semibold text-highlighted">
            <time :datetime="training.start">{{ day.format(new Date(training.start)) }}</time>
          </p>
          <p class="mt-1 text-sm text-muted">
            {{ training.times.length === 1 ? `${training.title} · ` : '' }}{{ training.times.join(' / ') }} Uhr
          </p>
        </template>
        <template v-else>
          <p v-if="regular" class="mt-3 font-semibold text-highlighted">
            {{ trainingWeekday(regular.weekday) }}s · {{ regular.youthTime }} / {{ regular.adultTime }} Uhr
          </p>
          <p class="mt-1 text-sm text-muted">
            Zum Vereinskalender <UIcon name="i-lucide-arrow-right" class="size-4 align-middle" aria-hidden="true" />
          </p>
        </template>
      </UPageCard>

      <UPageCard
        to="/spielplan"
        aria-label="Zum Spielplan"
        variant="subtle"
        :ui="cardUi"
        class="@container/match-day min-w-0 border-x border-transparent wrap-anywhere"
      >
        <h2 class="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-chart-line-up-duotone" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          {{ matchDay?.heading ?? 'Spielplan' }}
          <span v-if="matchDay?.more" class="tracking-normal">
            +{{ matchDay.more }}<span class="sr-only"> weitere {{ matchDay.more === 1 ? 'Partie' : 'Partien' }}. Insgesamt {{ matchDay.summary }}</span>
          </span>
          <time v-if="matchDay" :datetime="matchDay.date" class="ms-auto shrink-0 font-normal tracking-normal normal-case">
            {{ matchDay.label }}
          </time>
        </h2>
        <ul v-if="matchDay" class="mt-3 space-y-1 text-xs leading-5 text-toned @2xs/match-day:text-sm">
          <li v-for="(row, index) in matchDay.rows" :key="index" class="flex items-baseline gap-2">
            <span class="flex min-w-0 flex-1 gap-1">
              <span class="truncate" :class="{ 'shrink-0 font-semibold text-highlighted': row.homeTeam }">{{ row.home }}</span>
              –
              <span class="truncate" :class="{ 'shrink-0 font-semibold text-highlighted': row.awayTeam }">{{ row.away }}</span>
            </span>
            <span v-if="row.points" class="shrink-0 tabular-nums">
              <span :class="{ 'font-semibold text-highlighted': row.own === 'home' }">{{ row.points.home }}</span>:<span :class="{ 'font-semibold text-highlighted': row.own === 'away' }">{{ row.points.away }}</span>
            </span>
            <span v-else class="tabular-nums">{{ row.detail }}</span>
          </li>
        </ul>
        <p v-else class="mt-3 min-h-5 text-sm text-muted" role="status" :aria-busy="pending">
          <template v-if="week">
            {{ week.partial ? 'Spielplan derzeit unvollständig.' : 'Keine Spiele hinterlegt.' }}
          </template>
          <template v-else-if="!pending">
            Spielplan derzeit nicht verfügbar.
          </template>
          <template v-else-if="showLoading">
            Spielplan wird geladen …
          </template>
        </p>
        <p v-if="week?.partial && matchDay" class="mt-2 text-xs font-medium text-primary">
          Daten für einzelne Teams fehlen.
        </p>
      </UPageCard>
    </div>
  </div>
</template>
