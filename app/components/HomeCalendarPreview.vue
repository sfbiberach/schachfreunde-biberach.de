<script setup lang="ts">
import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { useIntersectionObserver } from '@vueuse/core'
import { displayedCalendarAge, HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

const props = defineProps<{ today: string, now: number }>()

// With scripting enabled the HTML parser keeps noscript contents as raw text.
const fallbackLink = `<a href="${HOME_CALENDAR_EMBED.replaceAll('&', '&amp;')}" class="text-sm text-primary underline">Vereinskalender in Google öffnen</a>`

const calendar = useTemplateRef('calendar')
const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const agenda = shallowRef<HomeCalendarPreview>()
const summary = shallowRef<Pick<HomeCalendarPreview, 'fetchedAt' | 'stale'> & {
  events: Pick<HomeCalendarPreview['events'][number], 'title' | 'start' | 'allDay'>[]
}>()
const age = computed(() => agenda.value && displayedCalendarAge(agenda.value, props.now))
const showSkeleton = useDelayedPending(() => status.value === 'pending' && !agenda.value)
const controller = new AbortController()

async function loadCalendar(view: 'training' | 'agenda') {
  const full = view === 'agenda'
  if (full) {
    if (status.value === 'pending') {
      return
    }
    if (age.value === 'expired') {
      agenda.value = undefined
    }
    status.value = 'pending'
  }
  const read = (recheck = false) => $fetch<HomeCalendarPreview>('/api/calendar-preview', {
    method: 'POST',
    query: { view: full ? undefined : 'training', recheck: recheck ? '1' : undefined },
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
    retry: 0,
  })
  function display(data: HomeCalendarPreview) {
    if (full) {
      agenda.value = data
      status.value = 'success'
    }
    // A later lazy agenda request can finish before the training projection.
    if (!summary.value || data.fetchedAt >= summary.value.fetchedAt) {
      summary.value = data
    }
  }

  try {
    const data = await read()
    display(data)
    if (data.stale && !controller.signal.aborted) {
      const updated = await read(true)
      if (!updated.stale) {
        display(updated)
      }
    }
  }
  catch {
    if (full && !agenda.value && !controller.signal.aborted) {
      status.value = 'error'
    }
  }
}

function loadAgenda() {
  if (status.value === 'idle') {
    void loadCalendar('agenda')
  }
}

defineExpose({ summary })

const proximity = 96

const { isSupported, stop } = useIntersectionObserver(calendar, (entries) => {
  if (entries.some(entry => entry.isIntersecting)) {
    stop()
    loadAgenda()
  }
}, { rootMargin: `${proximity}px 0px` })

onMounted(() => {
  const near = calendar.value && calendar.value.getBoundingClientRect().top <= window.innerHeight + proximity
  if (window.location.hash === '#training' || !isSupported.value || near) {
    stop()
    loadAgenda()
  }
  else {
    void loadCalendar('training')
  }
})
onUnmounted(() => controller.abort())
</script>

<template>
  <div
    ref="calendar"
    class="h-[min(60svh,32rem)] overflow-hidden rounded-xl border border-default bg-default sm:h-[min(65svh,36rem)]"
    :aria-busy="status === 'idle' || status === 'pending'"
  >
    <HomeCalendarAgenda
      v-if="agenda && age !== 'expired'"
      :events="agenda.events"
      :today="today"
      :fetched-at="agenda.fetchedAt"
      :stale="age === 'stale'"
    />
    <div v-else-if="status === 'error' || age === 'expired'" class="space-y-2 p-4">
      <p role="status" class="text-sm text-muted">
        Die Termine sind gerade nicht verfügbar.
      </p>
      <UButton variant="link" class="me-3 px-0" @click="loadCalendar('agenda')">
        Erneut versuchen
      </UButton>
      <ULink :to="HOME_CALENDAR_EMBED" external class="text-sm text-primary underline">
        Vereinskalender in Google öffnen
      </ULink>
    </div>
    <div v-else-if="showSkeleton" aria-hidden="true">
      <div class="border-b border-default px-3 py-2.5 sm:px-4">
        <USkeleton class="h-4 w-24 motion-reduce:animate-none" />
      </div>
      <div class="space-y-4 px-3 py-3 sm:px-4">
        <div v-for="row in 3" :key="row" class="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-4">
          <USkeleton class="h-7 w-6 motion-reduce:animate-none" />
          <div class="min-w-0 space-y-1.5">
            <USkeleton class="h-2.5 w-10 motion-reduce:animate-none" />
            <USkeleton class="h-3.5 max-w-48 motion-reduce:animate-none" :class="row === 2 ? 'w-2/3' : 'w-3/4'" />
          </div>
        </div>
      </div>
    </div>
  </div>
  <noscript v-html="fallbackLink" />
</template>
