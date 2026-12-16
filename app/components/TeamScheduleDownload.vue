<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { calendarEventsIcs } from '../utils/calendarEventIcs'
import { scheduleEvents } from '../utils/scheduleIcs'

const props = defineProps<{ games: WeekFixture[], season: string, team?: string, incomplete?: boolean }>()
const events = computed(() => scheduleEvents(props.games, props.season))
const countLabel = computed(() => events.value.length === 1 ? '1 Termin' : `${events.value.length} Termine`)
const description = computed(() => `${countLabel.value} · .ics${props.incomplete ? ' · Daten unvollständig' : ''}`)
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
  <UDropdownMenu
    v-if="events.length"
    :items="[{ label: 'Kalenderdatei herunterladen', description, icon: 'i-lucide-download', onSelect: download }]"
    :content="{ align: 'end' }"
  >
    <UButton
      aria-label="Weitere Spielplanaktionen"
      icon="i-lucide-ellipsis"
      color="neutral"
      variant="ghost"
      size="sm"
      square
      class="text-muted"
      :aria-describedby="events.length < games.length ? 'schedule-export-note' : undefined"
    />
  </UDropdownMenu>
  <span v-if="events.length < games.length" id="schedule-export-note" class="basis-full text-sm text-muted">
    Spiele ohne eindeutige Startzeit sind vom Export ausgenommen.
  </span>
</template>
