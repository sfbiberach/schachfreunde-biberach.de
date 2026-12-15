<script setup lang="ts">
import type { HomeCalendarEvent } from '../../shared/types/homeCalendar'
import { useResizeObserver } from '@vueuse/core'
import { calendarStamp, HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

const props = defineProps<{ events: HomeCalendarEvent[], today: string, fetchedAt: string, stale: boolean }>()

const timeZone = 'Europe/Berlin'
const dayKey = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone })
const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone })
const dayNumber = new Intl.DateTimeFormat('de-DE', { day: 'numeric', timeZone })
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone })
const time = new Intl.DateTimeFormat('de-DE', { timeStyle: 'short', timeZone })
const fullDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone })
const scrollArea = useTemplateRef('scrollArea')
const scrollport = computed(() => scrollArea.value?.$el as HTMLElement | undefined)
const content = useTemplateRef('content')
const scrollHint = useId()
const scrollable = ref(false)
const selected = shallowRef<HomeCalendarEvent>()
const detailsOpen = ref(false)
const detailsHistoryKey = useId()
const router = useRouter()
const scrollBehavior = router.options.scrollBehavior
const expanded = ref(false)
const expandedHistoryKey = useId()
let inExpandedHistoryEntry = false
const expandedTarget = useTemplateRef('expandedTarget')
const expandButton = useTemplateRef('expandButton')
let expansionOffset = 0
let modalUrl = ''

function setExpanded(value: boolean) {
  expansionOffset = scrollport.value?.scrollTop ?? 0
  expanded.value = value
  if (value) {
    modalUrl = window.location.href
    router.options.history.push(router.currentRoute.value.fullPath, { agendaExpanded: expandedHistoryKey })
    inExpandedHistoryEntry = true
  }
  else if (window.history.state?.agendaExpanded === expandedHistoryKey) {
    window.history.back()
  }
}

watch([expanded, expandedTarget], async ([open, target]) => {
  if (!open || target) {
    await nextTick()
    scrollport.value?.scrollTo({ top: expansionOffset, behavior: 'instant' })
  }
})

async function restoreExpandFocus(event: Event) {
  event.preventDefault()
  await nextTick()
  expandButton.value?.$el?.focus({ preventScroll: true })
}

async function saveEvent() {
  if (!selected.value) {
    return
  }
  const ics = await calendarEventIcs(selected.value)
  if (!ics) {
    return
  }
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'schachfreunde-termin.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

let detailsScrollPath: string | undefined
let trigger: HTMLButtonElement | undefined
let inDetailsHistoryEntry = false
let pageScroll = 0
let agendaScroll = 0
let scrollRestoration: ScrollRestoration | undefined

function restoreScroll() {
  scrollport.value?.scrollTo({ top: agendaScroll, behavior: 'instant' })
  window.scrollTo({ top: pageScroll, behavior: 'instant' })
}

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
  modalUrl = window.location.href
  pageScroll = window.scrollY
  agendaScroll = scrollport.value?.scrollTop ?? 0
  holdScrollRestoration()
  router.options.history.push(router.currentRoute.value.fullPath, { agendaDetails: detailsHistoryKey, agendaExpanded: expanded.value ? expandedHistoryKey : undefined })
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
  const samePage = window.location.href === modalUrl
  const isExpandedEntry = event.state?.agendaExpanded === expandedHistoryKey
  if (samePage && (inDetailsHistoryEntry || isDetailsEntry || inExpandedHistoryEntry || isExpandedEntry)) {
    detailsScrollPath = router.currentRoute.value.fullPath
  }
  if (expanded.value !== isExpandedEntry) {
    expansionOffset = scrollport.value?.scrollTop ?? 0
    expanded.value = isExpandedEntry
  }
  inExpandedHistoryEntry = isExpandedEntry
  if (isDetailsEntry && !inDetailsHistoryEntry) {
    holdScrollRestoration()
  }
  else if (inDetailsHistoryEntry) {
    if (samePage) {
      restoreScroll()
    }
    releaseScrollRestoration()
  }
  inDetailsHistoryEntry = isDetailsEntry
  detailsOpen.value = !!selected.value && isDetailsEntry
}

function restoreFocus(event: Event) {
  event.preventDefault()
  if (window.location.href === modalUrl) {
    restoreScroll()
  }
  const id = selected.value?.occurrenceId
  const target = id
    ? Array.from(scrollport.value?.querySelectorAll<HTMLButtonElement>('[data-occurrence]') ?? []).find(button => button.dataset.occurrence === id)
    : trigger?.isConnected ? trigger : undefined
  const focusTarget = target ?? scrollport.value
  focusTarget?.focus({ preventScroll: true })
  if (target && target !== trigger) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}

const scrollAfterNavigation: typeof scrollBehavior = (to, from, savedPosition) => {
  const dialogOnly = to.fullPath === from.fullPath && to.fullPath === detailsScrollPath
  detailsScrollPath = undefined
  // Vue Router still tracks the entry, but Nuxt must not revisit the page anchor.
  return dialogOnly ? false : scrollBehavior?.(to, from, savedPosition)
}

onMounted(() => {
  router.options.scrollBehavior = scrollAfterNavigation
  window.addEventListener('popstate', syncDetails, true)
})
onUnmounted(() => {
  window.removeEventListener('popstate', syncDetails, true)
  if (router.options.scrollBehavior === scrollAfterNavigation) {
    router.options.scrollBehavior = scrollBehavior
  }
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

function eventIdentity(event: HomeCalendarEvent) {
  return event.occurrenceId ?? JSON.stringify([event.start, event.title, event.location])
}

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

  const byMonth = new Map<string, { key: string, date: Date, events: { event: HomeCalendarEvent, occurrenceKey: string }[] }[]>()
  for (const [key, events] of [...grouped].sort(([a], [b]) => a.localeCompare(b))) {
    const month = key.slice(0, 7)
    const occurrences = new Map<string, number>()
    const day = {
      key,
      date: new Date(`${key}T12:00:00Z`),
      events: events.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start)).map((event) => {
        const identity = eventIdentity(event)
        const count = occurrences.get(identity) ?? 0
        occurrences.set(identity, count + 1)
        return { event, occurrenceKey: JSON.stringify([identity, count]) }
      }),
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
</script>

<template>
  <div class="flex h-full flex-col">
    <UModal
      :open="expanded"
      title="Vereinskalender"
      fullscreen
      :content="{ onCloseAutoFocus: restoreExpandFocus }"
      :ui="{ body: 'flex min-h-0 flex-1 flex-col overflow-hidden p-0 sm:p-0' }"
      @update:open="setExpanded"
    >
      <template #body>
        <div ref="expandedTarget" class="min-h-0 flex-1" />
      </template>
    </UModal>
    <Teleport :to="expandedTarget || 'body'" :disabled="!(expanded && expandedTarget)">
      <div class="flex h-full min-h-0 flex-col">
        <p v-if="stale" role="status" class="px-3 py-2 text-sm text-muted sm:px-4">
          Kalender nicht aktuell. Stand <time :datetime="fetchedAt">{{ calendarStamp(fetchedAt) }}</time>
        </p>
        <UScrollArea
          ref="scrollArea"
          as="section"
          aria-label="Vereinskalender"
          :aria-describedby="scrollable ? scrollHint : undefined"
          :tabindex="scrollable ? 0 : -1"
          class="agenda-scrollport min-h-0 flex-1 scroll-pt-12 focus-visible:-outline-offset-2"
        >
          <div ref="content">
            <p v-if="!months.size" class="px-3 py-6 text-sm text-muted">
              {{ stale ? 'Keine aktuellen Termine bestätigt.' : 'Keine anstehenden Termine.' }}
            </p>
            <div v-for="[key, days] in months" :key="key">
              <h3 class="sticky top-0 z-10 border-b border-default bg-default px-3 py-2.5 font-sans! text-sm font-semibold text-highlighted sm:px-4">
                {{ monthLabel.format(days[0]!.date) }}
              </h3>
              <ul class="space-y-2 px-2 py-2 sm:px-3">
                <li
                  v-for="day in days"
                  :key="day.key"
                  class="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-1.5"
                >
                  <h4 class="border-e border-default pt-1.5 text-center font-sans!">
                    <time :datetime="day.key" :aria-current="day.key === today ? 'date' : undefined">
                      <span class="sr-only">{{ day.key === today ? 'Heute, ' : '' }}{{ fullDate.format(day.date) }}</span>
                      <span aria-hidden="true" class="block text-base/5 font-semibold tabular-nums" :class="day.key === today ? 'text-primary' : 'text-highlighted'">
                        {{ dayNumber.format(day.date) }}.
                      </span>
                      <span aria-hidden="true" class="block text-xs/4 font-normal text-muted">{{ weekday.format(day.date) }}</span>
                    </time>
                  </h4>
                  <ul>
                    <li v-for="{ event, occurrenceKey } in day.events" :key="occurrenceKey">
                      <UButton
                        type="button"
                        color="neutral"
                        variant="ghost"
                        trailing-icon="i-lucide-chevron-right"
                        :data-occurrence="event.occurrenceId"
                        aria-haspopup="dialog"
                        class="min-h-11 w-full justify-between px-2 py-1 text-start whitespace-normal focus-visible:z-1 pointer-coarse:hover:bg-transparent"
                        :ui="{ trailingIcon: 'size-4 text-muted' }"
                        @click="openDetails(event, $event.currentTarget)"
                      >
                        <span class="min-w-0">
                          <time :datetime="event.start" class="block text-xs/4 text-muted tabular-nums">
                            {{ event.allDay ? 'Ganztägig' : time.format(new Date(event.start)) }}
                          </time>
                          <span class="block wrap-anywhere text-sm/5 font-normal text-toned">{{ event.title }}</span>
                        </span>
                      </UButton>
                    </li>
                  </ul>
                </li>
              </ul>
            </div>
          </div>
        </UScrollArea>
        <div class="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-default px-3 py-1 sm:px-4">
          <span v-if="!stale" class="me-auto text-xs text-muted">Stand <time :datetime="fetchedAt">{{ calendarStamp(fetchedAt) }}</time></span>
          <ULink
            :to="HOME_CALENDAR_EMBED"
            class="inline-flex min-h-6 items-center rounded-sm text-xs text-muted underline-offset-4 hover:text-highlighted hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            external
            target="_blank"
            rel="noopener noreferrer"
          >
            In Google Kalender öffnen
          </ULink>
          <UButton
            v-if="!expanded"
            ref="expandButton"
            aria-label="Vereinskalender vergrößern"
            icon="i-lucide-maximize-2"
            color="neutral"
            variant="ghost"
            size="sm"
            square
            class="shrink-0"
            @click="setExpanded(true)"
          />
        </div>
      </div>
    </Teleport>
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
        header: 'min-h-0 px-4 pe-16 pt-4 pb-2 sm:px-6 sm:pe-16',
        wrapper: 'min-w-0 flex-1',
        title: 'font-sans! text-base leading-6 wrap-anywhere',
        body: 'min-h-0 px-4 pt-2 pb-4 sm:px-6',
      }"
      @update:open="closeDetails"
    >
      <template #body>
        <div v-if="selected" class="space-y-3 text-sm wrap-anywhere text-toned">
          <dl class="space-y-3">
            <div>
              <dt class="sr-only">
                Datum und Uhrzeit
              </dt>
              <dd>
                <time :datetime="selected.start" class="block font-semibold text-highlighted">{{ detailDate }}</time>
                <span class="block tabular-nums">{{ detailTime }}</span>
              </dd>
            </div>
            <div v-if="selected.location">
              <dt class="text-xs font-semibold text-muted">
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
          <UButton
            v-if="selected.title.trim() && calendarEventTimes(selected)"
            label="Termin speichern"
            icon="i-lucide-calendar-plus"
            color="neutral"
            variant="outline"
            size="sm"
            @click="saveEvent"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) and (forced-colors: none) {
  .agenda-scrollport {
    scrollbar-width: thin;
    scrollbar-color: var(--ui-border-accented) transparent;
  }
}
</style>
