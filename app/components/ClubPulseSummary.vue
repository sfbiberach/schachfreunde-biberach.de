<script setup lang="ts">
import type { ClubPulseWeek } from '~~/shared/types/clubPulse'
import type { HomeCalendarEvent, HomeCalendarPreview } from '~~/shared/types/homeCalendar'
import { useMediaQuery } from '@vueuse/core'
import { UCollapsible, UPopover } from '#components'
import { calendarStamp, displayedCalendarAge } from '../../shared/constants/homeCalendar'
import { formatMatchWeek, nextClubTraining, summarizeFixtures } from '../utils/clubWeek'

const props = defineProps<{
  week?: ClubPulseWeek
  pending: boolean
  now: number
  status?: string
  calendar?: Pick<HomeCalendarPreview, 'fetchedAt' | 'stale'> & {
    events: Pick<HomeCalendarEvent, 'title' | 'start' | 'allDay'>[]
  }
}>()
const emit = defineEmits<{ training: [event: MouseEvent] }>()
const games = computed(() => props.week?.fixtures ?? [])
const schedule = computed(() => ({ path: '/spielplan', query: { week: props.week?.from } }))
const summary = computed(() => summarizeFixtures(games.value))
const age = computed(() => props.calendar && displayedCalendarAge(props.calendar, props.now))
const training = computed(() => age.value === 'fresh' && props.calendar ? nextClubTraining(props.calendar.events, props.now) : undefined)
const desktop = useMediaQuery('(min-width: 64rem)', { ssrWidth: 0 })
const cardUi = { container: 'block sm:p-4 lg:block' }
const day = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Berlin',
})
const popover = {
  content: { align: 'end' as const, collisionPadding: { top: 80, bottom: 12, left: 12, right: 12 } },
  ui: { content: 'w-96 max-h-[min(24rem,var(--reka-popover-content-available-height))] overflow-y-auto overscroll-contain px-4 py-1' },
}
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
          Nächstes Training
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
          <p class="mt-3 font-semibold text-highlighted">
            Training und Termine
          </p>
          <p v-if="age === 'stale' && calendar" class="mt-1 text-sm text-muted">
            Training nicht bestätigt. Stand <time :datetime="calendar.fetchedAt">{{ calendarStamp(calendar.fetchedAt) }}</time>
          </p>
          <p v-else class="mt-1 text-sm text-muted">
            {{ status === 'error' || age === 'expired' ? 'Kalender derzeit nicht verfügbar.' : status === 'success' ? 'Kein Training im Kalender eingetragen.' : 'Kalender wird geladen …' }}
          </p>
        </template>
      </UPageCard>

      <UPageCard
        :to="schedule"
        :aria-label="week ? `Zum Spielplan für ${formatMatchWeek(week)}` : 'Zum Spielplan'"
        variant="subtle"
        :ui="cardUi"
        class="min-w-0 border-x border-transparent wrap-anywhere"
      >
        <h2 class="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted" :class="{ 'pe-20': games.length }">
          <UIcon name="i-ph-chart-line-up-duotone" class="size-4 shrink-0 text-primary" aria-hidden="true" />
          {{ week?.previous ? 'Letzte Spielwoche' : week?.preview ? 'Vorschau' : 'Spielwoche' }}
        </h2>
        <p v-if="week" class="mt-3 font-semibold text-highlighted">
          {{ formatMatchWeek(week) }}
        </p>
        <template v-if="games.length">
          <p class="mt-1 text-sm text-muted">
            {{ summary }}
          </p>
          <component :is="desktop ? UPopover : UCollapsible" v-bind="desktop ? popover : {}">
            <template #default="{ open }">
              <UButton
                label="Details"
                aria-label="Details zur Spielwoche"
                color="neutral"
                variant="ghost"
                size="sm"
                :trailing-icon="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                class="absolute end-2 top-2 z-10"
              />
            </template>
            <template #anchor>
              <span aria-hidden="true" class="pointer-events-none absolute inset-0" />
            </template>
            <template #content>
              <LeagueFixtures class="relative z-10" :games="games" :schedule="schedule" />
            </template>
          </component>
        </template>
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
