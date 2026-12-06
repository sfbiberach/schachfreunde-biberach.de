<script setup lang="ts">
import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

defineProps<{ enabled: boolean, today: string }>()

const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const agenda = shallowRef<HomeCalendarPreview>()
const showAgenda = ref(false)
const berlin = 'Europe/Berlin'
const date = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: berlin })
const time = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone: berlin })

async function toggleAgenda() {
  if (agenda.value) {
    showAgenda.value = !showAgenda.value
    return
  }
  if (status.value !== 'idle') {
    return
  }

  status.value = 'pending'
  try {
    agenda.value = await $fetch<HomeCalendarPreview>('/api/calendar-preview', {
      method: 'POST',
      timeout: 5000,
      retry: 0,
    })
    showAgenda.value = true
    status.value = 'success'
  }
  catch {
    status.value = 'error'
  }
}
</script>

<template>
  <div class="min-w-0">
    <div v-if="enabled" class="mb-4 space-y-2">
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          :label="showAgenda ? 'Google-Kalender anzeigen' : 'Alternative Agenda testen'"
          color="neutral"
          variant="outline"
          :loading="status === 'pending'"
          :disabled="status === 'error'"
          :aria-expanded="showAgenda"
          aria-controls="home-calendar-preview"
          @click="toggleAgenda"
        />
        <ULink :to="HOME_CALENDAR_EMBED" external class="text-sm text-primary underline">
          Vollständigen Google-Kalender öffnen
        </ULink>
      </div>
      <p v-if="status === 'error'" role="status" class="text-sm text-muted">
        Die alternative Agenda konnte nicht geladen werden. Der Google-Kalender bleibt verfügbar.
      </p>
      <p v-else-if="agenda" role="status" class="text-sm text-muted">
        {{ agenda.source === 'feed' ? 'Direkt von Google geladen.' : 'Aus dem Vorschau-Zwischenspeicher geladen.' }}
        Stand <time :datetime="agenda.fetchedAt">{{ date.format(new Date(agenda.fetchedAt)) }}, {{ time.format(new Date(agenda.fetchedAt)) }} Uhr</time>.
      </p>
    </div>

    <div v-if="enabled" id="home-calendar-preview">
      <HomeCalendarAgenda v-if="showAgenda && agenda" :events="agenda.events" :today="today" />
      <slot v-else />
    </div>
    <slot v-else />
  </div>
</template>
