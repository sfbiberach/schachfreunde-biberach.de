<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { calendarEventsIcs } from '../utils/calendarEventIcs'
import { scheduleEvents } from '../utils/scheduleIcs'

const props = defineProps<{ games: WeekFixture[], season: string, team?: string }>()
const events = computed(() => scheduleEvents(props.games, props.season))
const toast = useToast()

async function download() {
  const name = `spielplan-${props.season.replace('/', '-')}-${props.team ?? 'alle'}.ics`
  try {
    const ics = await calendarEventsIcs(events.value)
    if (!ics) {
      throw new Error('No valid calendar entries')
    }
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.download = name
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  catch {
    toast.add({ title: 'Kalenderdatei konnte nicht erstellt werden.', color: 'error' })
  }
}
</script>

<template>
  <UButton
    v-if="events.length"
    label="Kalenderdatei"
    icon="i-lucide-download"
    color="neutral"
    variant="ghost"
    size="sm"
    :aria-label="`Kalenderdatei herunterladen (.ics) · ${events.length} ${events.length === 1 ? 'Termin' : 'Termine'}`"
    :aria-describedby="events.length < games.length ? 'schedule-export-note' : undefined"
    @click="download"
  />
  <span v-if="events.length < games.length" id="schedule-export-note" class="basis-full text-sm text-muted">
    Spiele ohne eindeutige Startzeit sind vom Export ausgenommen.
  </span>
</template>
