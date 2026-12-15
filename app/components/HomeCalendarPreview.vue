<script setup lang="ts">
import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { useIntersectionObserver } from '@vueuse/core'
import { displayedCalendarAge, HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

const props = defineProps<{ today: string, now: number }>()
const emit = defineEmits<{ deferred: [] }>()

// With scripting enabled the HTML parser keeps noscript contents as raw text.
const fallbackLink = `<a href="${HOME_CALENDAR_EMBED.replaceAll('&', '&amp;')}" class="text-sm text-primary underline">Vereinskalender in Google öffnen</a>`

const calendar = useTemplateRef('calendar')
const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const agenda = shallowRef<HomeCalendarPreview>()
const age = computed(() => agenda.value && displayedCalendarAge(agenda.value, props.now))
const showSkeleton = useDelayedPending(() => status.value === 'pending' && !agenda.value)
const controller = new AbortController()

async function loadAgenda() {
  if (status.value !== 'idle') {
    return
  }
  status.value = 'pending'
  try {
    agenda.value = await $fetch<HomeCalendarPreview>('/api/calendar-preview', {
      method: 'POST',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      retry: 0,
    })
    status.value = 'success'
  }
  catch {
    if (!controller.signal.aborted) {
      status.value = 'error'
    }
  }
}

defineExpose({ agenda, status })

const proximity = 96

const { isSupported, stop } = useIntersectionObserver(calendar, (entries) => {
  if (entries.some(entry => entry.isIntersecting)) {
    stop()
    void loadAgenda()
  }
}, { rootMargin: `${proximity}px 0px` })

onMounted(() => {
  const near = calendar.value && calendar.value.getBoundingClientRect().top <= window.innerHeight + proximity
  if (window.location.hash === '#training' || !isSupported.value || near) {
    stop()
    void loadAgenda()
  }
  else {
    emit('deferred')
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
