<script setup lang="ts">
import type { HomeCalendarEvent, HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

defineProps<{ enabled: boolean }>()

const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const agenda = shallowRef<HomeCalendarPreview>()
const showAgenda = ref(false)
const berlin = 'Europe/Berlin'
const month = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: berlin })
const date = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: berlin })
const time = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone: berlin })

function eventStart(event: HomeCalendarEvent) {
  return new Date(event.allDay ? `${event.start}T12:00:00Z` : event.start)
}

const months = computed(() => {
  const groups = new Map<string, HomeCalendarEvent[]>()
  for (const event of agenda.value?.events ?? []) {
    const label = month.format(eventStart(event))
    const group = groups.get(label)
    if (group) {
      group.push(event)
    }
    else {
      groups.set(label, [event])
    }
  }
  return groups
})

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
      <section v-if="showAgenda && agenda" aria-label="Vereinskalender" class="space-y-6">
        <p v-if="!months.size" class="text-sm text-muted">
          Keine anstehenden Termine.
        </p>
        <div v-for="[label, events] in months" :key="label">
          <h3 class="mb-2 text-lg font-semibold text-highlighted">
            {{ label }}
          </h3>
          <ul class="divide-y divide-default">
            <li v-for="(event, index) in events" :key="index" class="grid gap-x-4 gap-y-0.5 py-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
              <time :datetime="event.start" class="text-muted tabular-nums">
                {{ date.format(eventStart(event)) }} · {{ event.allDay ? 'Ganztägig' : time.format(eventStart(event)) }}
              </time>
              <span class="wrap-anywhere text-toned">{{ event.title }}</span>
            </li>
          </ul>
        </div>
      </section>
      <slot v-else />
    </div>
    <slot v-else />
  </div>
</template>
