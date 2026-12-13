<script setup lang="ts">
import type { ClubPulseWeek } from '~~/shared/types/clubPulse'
import type { HomeCalendarEvent } from '~~/shared/types/homeCalendar'
import { comparisonRange, nextClubTraining } from '../utils/comparison'

const props = defineProps<{
  week?: ClubPulseWeek
  pending: boolean
  now: number
  status?: string
  events?: HomeCalendarEvent[]
}>()
const games = computed(() => props.week?.fixtures ?? [])
const summary = computed(() => {
  const total = games.value.length
  const finished = games.value.filter(game => game.result).length
  const results = finished === 1 ? '1 Ergebnis' : `${finished} Ergebnisse`
  return `${total} ${total === 1 ? 'Spiel' : 'Spiele'}${finished ? ` · ${results}` : ''}`
})
const training = computed(() => nextClubTraining(props.events ?? [], props.now))
const start = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Berlin',
})
</script>

<template>
  <div class="space-y-4 text-sm">
    <section>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-semibold text-highlighted">
          {{ week?.previous ? 'Letzte Spielwoche' : week?.preview ? 'Vorschau' : 'Spielwoche' }}
        </h2>
        <UBadge variant="subtle" color="neutral">
          Variante B
        </UBadge>
      </div>
      <p v-if="week" class="mt-1 text-muted">
        {{ comparisonRange(week) }}
      </p>
      <UCollapsible v-if="games.length" class="mt-2">
        <template #default="{ open }">
          <UButton block color="neutral" variant="soft" class="justify-between" :trailing-icon="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'">
            {{ summary }}
          </UButton>
        </template>
        <template #content>
          <ComparisonFixtures :games="games" :now="now" />
        </template>
      </UCollapsible>
      <p v-else class="mt-1 text-muted">
        {{ week ? 'Keine Spiele hinterlegt.' : pending ? 'Spielplan wird geladen …' : 'Spielplan derzeit nicht verfügbar.' }}
      </p>
      <p v-if="week?.partial" class="mt-1 text-muted">
        Daten für einzelne Teams fehlen.
      </p>
    </section>
    <USeparator />
    <section class="space-y-1">
      <h2 class="font-semibold text-highlighted">
        Nächstes Training
      </h2>
      <p v-if="training">
        {{ training.title }} · <time :datetime="training.start">{{ start.format(new Date(training.start)) }} Uhr</time>
      </p>
      <p v-else class="text-muted">
        {{ status === 'error' ? 'Kalender derzeit nicht verfügbar.' : status === 'success' ? 'Kein Training im Kalender eingetragen.' : 'Kalender wird geladen …' }}
      </p>
      <ULink to="#training" class="inline-block text-primary hover:underline">
        Training und Termine
      </ULink>
    </section>
  </div>
</template>
