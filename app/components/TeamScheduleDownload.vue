<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { calendarEventsIcs } from '../utils/calendarEventIcs'
import { scheduleEvents } from '../utils/scheduleIcs'

const props = defineProps<{ games: WeekFixture[], season: string, team?: string }>()
const events = computed(() => scheduleEvents(props.games, props.season))
const countLabel = computed(() => events.value.length === 1 ? '1 Termin' : `${events.value.length} Termine`)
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
  <template v-if="events.length">
    <UDropdownMenu
      :items="[{ label: 'Kalenderdatei herunterladen', description: `${countLabel} · .ics`, icon: 'i-lucide-download', onSelect: download }]"
      :content="{ align: 'end' }"
    >
      <UButton
        aria-label="Weitere Spielplanaktionen"
        icon="i-lucide-ellipsis"
        color="neutral"
        variant="ghost"
        size="sm"
        square
        class="text-muted sm:hidden"
        :aria-describedby="events.length < games.length ? 'schedule-export-note' : undefined"
      />
    </UDropdownMenu>
    <UButton
      label="Kalenderdatei"
      icon="i-lucide-download"
      color="neutral"
      variant="ghost"
      size="sm"
      class="hidden sm:inline-flex"
      :aria-label="`Kalenderdatei herunterladen (.ics) · ${countLabel}`"
      :aria-describedby="events.length < games.length ? 'schedule-export-note' : undefined"
      @click="download"
    />
  </template>
  <span v-if="events.length < games.length" id="schedule-export-note" class="basis-full text-sm text-muted">
    Spiele ohne eindeutige Startzeit sind vom Export ausgenommen.
  </span>
</template>
