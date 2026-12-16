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
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
    <UButton
      v-if="events.length"
      label="Saison herunterladen (.ics)"
      icon="i-lucide-download"
      color="neutral"
      variant="outline"
      size="sm"
      aria-describedby="schedule-export-note"
      @click="download"
    />
    <p id="schedule-export-note" class="text-sm text-muted">
      <template v-if="events.length">
        {{ events.length === 1 ? '1 Termin' : `${events.length} Termine` }} · Verlegungen werden nach dem Import nicht automatisch übernommen.
      </template>
      <span v-if="events.length < games.length">Spiele ohne eindeutige Startzeit sind vom Export ausgenommen.</span>
    </p>
  </div>
</template>
