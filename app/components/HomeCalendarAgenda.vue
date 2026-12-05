<script setup lang="ts">
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { useResizeObserver } from '@vueuse/core'

const props = defineProps<{ events: HomeCalendarEvent[], today: string }>()

const timeZone = 'Europe/Berlin'
const dayKey = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone })
const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone })
const dayLabel = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone })
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone })
const time = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone })
const scrollport = useTemplateRef('scrollport')
const content = useTemplateRef('content')
const scrollHint = useId()
const scrollable = ref(false)

function checkOverflow() {
  const region = scrollport.value
  scrollable.value = !!region && region.scrollHeight > region.clientHeight + 1
}

useResizeObserver(scrollport, checkOverflow)
useResizeObserver(content, checkOverflow)

const months = computed(() => {
  const grouped = new Map<string, HomeCalendarEvent[]>()
  for (const event of props.events) {
    const key = event.allDay ? event.start : dayKey.format(new Date(event.start))
    const day = grouped.get(key)
    if (day) {
      day.push(event)
    }
    else {
      grouped.set(key, [event])
    }
  }

  const byMonth = new Map<string, { key: string, date: Date, events: HomeCalendarEvent[] }[]>()
  for (const [key, events] of [...grouped].sort(([a], [b]) => a.localeCompare(b))) {
    const month = key.slice(0, 7)
    const day = {
      key,
      date: new Date(`${key}T12:00:00Z`),
      events: events.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start)),
    }
    const days = byMonth.get(month)
    if (days) {
      days.push(day)
    }
    else {
      byMonth.set(month, [day])
    }
  }
  return byMonth
})

const nextDay = computed(() => [...months.value.values()].flat().find(day => day.key >= props.today)?.key)
</script>

<template>
  <div>
    <section
      ref="scrollport"
      aria-label="Vereinskalender"
      :aria-describedby="scrollable ? scrollHint : undefined"
      :tabindex="scrollable ? 0 : undefined"
      class="max-h-[min(60svh,32rem)] overflow-y-auto rounded-xl border border-default bg-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:max-h-[min(65svh,36rem)]"
    >
      <div ref="content" class="divide-y divide-default">
        <p v-if="!months.size" class="px-3 py-6 text-sm text-muted">
          Keine anstehenden Termine.
        </p>
        <div v-for="[key, days] in months" :key="key">
          <h3 class="sticky top-0 z-10 border-b border-default bg-elevated px-3 py-2 text-sm font-semibold text-highlighted sm:px-4">
            {{ monthLabel.format(days[0]!.date) }}
          </h3>
          <ul class="divide-y divide-default">
            <li
              v-for="day in days"
              :key="day.key"
              class="min-w-0 px-3 py-2.5 sm:px-4"
            >
              <h4 class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-sans! text-sm font-semibold">
                <time
                  :datetime="day.key"
                  :aria-current="day.key === today ? 'date' : undefined"
                >
                  <span v-if="day.key === today" class="sr-only">{{ 'Heute ' }}</span>
                  <span :class="day.key === today ? 'text-primary' : 'text-highlighted'">{{ dayLabel.format(day.date) }}</span>
                  <span aria-hidden="true" class="font-normal text-muted">{{ ' · ' }}</span>
                  <span class="font-normal text-muted">{{ weekday.format(day.date) }}</span>
                </time>
                <span v-if="day.key === nextDay && day.key > today" class="text-xs font-normal text-muted">
                  Nächster Termin
                </span>
              </h4>
              <ul class="mt-1.5 space-y-2.5">
                <li v-for="(event, index) in day.events" :key="index" class="min-w-0">
                  <time :datetime="event.start" class="block text-xs leading-4 text-muted tabular-nums">
                    {{ event.allDay ? 'Ganztägig' : time.format(new Date(event.start)) }}
                  </time>
                  <p class="wrap-anywhere text-sm leading-5 text-toned">
                    {{ event.title }}
                  </p>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </section>
    <p v-if="scrollable" :id="scrollHint" class="sr-only">
      Scrollbarer Kalenderbereich. Weitere Termine sind mit den Pfeiltasten erreichbar.
    </p>
  </div>
</template>
