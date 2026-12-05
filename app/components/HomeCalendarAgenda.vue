<script setup lang="ts">
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { useResizeObserver } from '@vueuse/core'
import { HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

const props = defineProps<{ events: HomeCalendarEvent[], today: string }>()

const timeZone = 'Europe/Berlin'
const dayKey = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone })
const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone })
const dayLabel = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone })
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone })
const time = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone })
const fullDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone })
const scrollport = useTemplateRef('scrollport')
const content = useTemplateRef('content')
const scrollHint = useId()
const scrollable = ref(false)
const selected = shallowRef<HomeCalendarEvent>()
const detailsOpen = ref(false)
const detailsHistoryKey = useId()
let trigger: HTMLButtonElement | undefined
let detailsUrl = ''
let inDetailsHistoryEntry = false
let pageScroll = 0
let scrollRestoration: ScrollRestoration | undefined

function holdScrollRestoration() {
  scrollRestoration = window.history.scrollRestoration
  window.history.scrollRestoration = 'manual'
}

function releaseScrollRestoration() {
  if (scrollRestoration) {
    window.history.scrollRestoration = scrollRestoration
    scrollRestoration = undefined
  }
}

function openDetails(event: HomeCalendarEvent, target: EventTarget | null) {
  if (detailsOpen.value || !(target instanceof HTMLButtonElement)) {
    return
  }
  selected.value = event
  trigger = target
  detailsUrl = window.location.href
  pageScroll = window.scrollY
  holdScrollRestoration()
  window.history.pushState({ ...window.history.state, agendaDetails: detailsHistoryKey }, '')
  inDetailsHistoryEntry = true
  detailsOpen.value = true
}

function closeDetails(open: boolean) {
  if (open || !detailsOpen.value) {
    return
  }
  detailsOpen.value = false
  if (window.history.state?.agendaDetails === detailsHistoryKey) {
    window.history.back()
  }
}

function syncDetails(event: PopStateEvent) {
  const isDetailsEntry = event.state?.agendaDetails === detailsHistoryKey
  const samePage = window.location.href === detailsUrl
  if (samePage && (inDetailsHistoryEntry || isDetailsEntry)) {
    // These entries change dialog state only. Nuxt would scroll to the page hash.
    event.stopImmediatePropagation()
  }
  if (isDetailsEntry) {
    holdScrollRestoration()
  }
  else if (inDetailsHistoryEntry) {
    if (samePage) {
      window.scrollTo({ top: pageScroll, behavior: 'instant' })
    }
    releaseScrollRestoration()
  }
  inDetailsHistoryEntry = isDetailsEntry
  detailsOpen.value = !!selected.value && isDetailsEntry
}

function restoreFocus(event: Event) {
  event.preventDefault()
  trigger?.focus({ preventScroll: true })
  if (window.location.href === detailsUrl) {
    window.scrollTo({ top: pageScroll, behavior: 'instant' })
  }
}

onMounted(() => window.addEventListener('popstate', syncDetails, true))
onUnmounted(() => {
  window.removeEventListener('popstate', syncDetails, true)
  releaseScrollRestoration()
})

const detailDate = computed(() => {
  const event = selected.value
  if (!event) {
    return ''
  }
  const start = new Date(event.allDay ? `${event.start}T12:00:00Z` : event.start)
  const end = new Date(event.allDay ? `${event.end}T12:00:00Z` : event.end)
  if (event.allDay) {
    // iCal all-day end dates are exclusive.
    end.setUTCDate(end.getUTCDate() - 1)
    return start < end ? fullDate.formatRange(start, end) : fullDate.format(start)
  }
  return start < end && dayKey.format(start) !== dayKey.format(end)
    ? fullDate.formatRange(start, end)
    : fullDate.format(start)
})

const detailTime = computed(() => {
  const event = selected.value
  if (!event) {
    return ''
  }
  if (event.allDay) {
    return 'Ganztägig'
  }
  const start = new Date(event.start)
  const end = new Date(event.end)
  return start < end ? `${time.format(start)}–${time.format(end)} Uhr` : `${time.format(start)} Uhr`
})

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
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    class="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-1 py-1 text-left hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary pointer-coarse:hover:bg-transparent"
                    @click="openDetails(event, $event.currentTarget)"
                  >
                    <span class="min-w-0">
                      <time :datetime="event.start" class="block text-xs leading-4 text-muted tabular-nums">
                        {{ event.allDay ? 'Ganztägig' : time.format(new Date(event.start)) }}
                      </time>
                      <span class="block wrap-anywhere text-sm leading-5 text-toned">{{ event.title }}</span>
                    </span>
                    <UIcon name="i-lucide-chevron-right" aria-hidden="true" class="size-4 shrink-0 text-muted" />
                  </button>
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
    <UModal
      :open="detailsOpen"
      :title="selected?.title"
      :content="{ onCloseAutoFocus: restoreFocus }"
      :ui="{
        overlay: 'bg-black/70 backdrop-blur-sm',
        content: 'max-w-md divide-y-0',
        header: 'min-h-0 items-start gap-3 px-4 pt-4 pb-2 sm:px-6',
        wrapper: 'min-w-0 flex-1 pt-1',
        title: 'font-sans! text-base leading-6 wrap-anywhere',
        body: 'min-h-0 px-4 py-2 sm:px-6',
        footer: 'shrink-0 px-4 pt-2 pb-4 sm:px-6',
      }"
      @update:open="closeDetails"
    >
      <template #close>
        <UButton
          icon="i-lucide-x"
          aria-label="Termindetails schließen"
          color="neutral"
          variant="ghost"
          square
          class="size-11 shrink-0 justify-center"
        />
      </template>
      <template #body>
        <div v-if="selected" class="space-y-3 text-sm wrap-anywhere text-toned">
          <dl class="space-y-3">
            <div>
              <dt class="text-xs font-medium text-muted">
                Datum und Uhrzeit
              </dt>
              <dd class="mt-0.5">
                <time :datetime="selected.start" class="block">{{ detailDate }}</time>
                <span class="block tabular-nums">{{ detailTime }}</span>
              </dd>
            </div>
            <div v-if="selected.location">
              <dt class="text-xs font-medium text-muted">
                Ort
              </dt>
              <dd class="mt-0.5">
                {{ selected.location }}
              </dd>
            </div>
          </dl>
          <p v-if="selected.description" class="whitespace-pre-line">
            {{ selected.description }}
          </p>
        </div>
      </template>
      <template #footer>
        <UButton
          :to="selected?.eventUrl ?? HOME_CALENDAR_EMBED"
          :label="selected?.eventUrl ? 'Termin in Google Kalender öffnen' : 'Vereinskalender in Google öffnen'"
          color="neutral"
          variant="link"
          class="min-h-11 whitespace-normal text-left"
          external
          trailing-icon="i-lucide-external-link"
          target="_blank"
          rel="noopener noreferrer"
        />
      </template>
    </UModal>
  </div>
</template>
