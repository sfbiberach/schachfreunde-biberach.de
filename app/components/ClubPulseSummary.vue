<script setup lang="ts">
import type { ClubPulseWeek } from '~~/shared/types/clubPulse'
import type { HomeCalendarEvent, HomeCalendarPreview } from '~~/shared/types/homeCalendar'
import type { TrainingSchedule } from '~~/shared/types/training'
import { displayedCalendarAge } from '../../shared/constants/homeCalendar'
import { formatMatchWeek, nextClubTraining, summarizeFixtures, weekResults } from '../utils/clubWeek'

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
const games = computed(() => props.week?.fixtures ?? [])
const summary = computed(() => summarizeFixtures(games.value))
const results = computed(() => props.week?.previous ? weekResults(games.value) : [])
const more = computed(() => games.value.length - results.value.length)
const age = computed(() => props.calendar && displayedCalendarAge(props.calendar, props.now))
const training = computed(() => age.value === 'fresh' && props.calendar ? nextClubTraining(props.calendar.events, props.now) : undefined)
const cardUi = { container: 'block sm:p-4 lg:block' }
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
        class="min-w-0 border-x border-transparent wrap-anywhere"
      >
        <h2 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
          <UIcon name="i-ph-chart-line-up-duotone" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          {{ week?.previous ? 'Letzte Spielwoche' : week?.preview ? 'Vorschau' : 'Spielwoche' }}
        </h2>
        <p v-if="week" class="mt-3 font-semibold text-highlighted">
          {{ formatMatchWeek(week) }}
        </p>
        <template v-if="results.length">
          <ul class="mt-1 space-y-1 text-sm text-toned">
            <li v-for="(row, index) in results" :key="index" class="flex items-baseline justify-between gap-2">
              <span>
                <span :class="{ 'font-semibold text-highlighted': row.own === 'home' }">{{ row.home }}</span>
                –
                <span :class="{ 'font-semibold text-highlighted': row.own === 'away' }">{{ row.away }}</span>
              </span>
              <span v-if="row.points" class="shrink-0 tabular-nums">
                <span :class="{ 'font-semibold text-highlighted': row.own === 'home' }">{{ row.points.home }}</span>:<span :class="{ 'font-semibold text-highlighted': row.own === 'away' }">{{ row.points.away }}</span>
              </span>
              <span v-else>{{ row.result }}</span>
            </li>
          </ul>
          <p v-if="more" class="mt-1 text-xs text-muted">
            + {{ more }} {{ more === 1 ? 'weiteres Spiel' : 'weitere Spiele' }}
          </p>
        </template>
        <p v-else-if="games.length" class="mt-1 text-sm text-muted">
          {{ summary }}
        </p>
        <p v-else class="text-sm text-muted" :class="week ? 'mt-1' : 'mt-3'">
          {{ week ? 'Keine Spiele hinterlegt.' : pending ? 'Spielplan wird geladen …' : 'Spielplan derzeit nicht verfügbar.' }}
        </p>
        <p v-if="week?.partial" class="mt-2 text-xs font-medium text-primary">
          Daten für einzelne Teams fehlen.
        </p>
      </UPageCard>
    </div>
  </div>
</template>
