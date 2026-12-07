<script setup lang="ts">
import type { HomeCalendarPreview } from '../../shared/types/homeCalendar'
import { useIntersectionObserver } from '@vueuse/core'
import { HOME_CALENDAR_EMBED } from '../../shared/constants/homeCalendar'

defineProps<{ today: string }>()

const calendar = useTemplateRef('calendar')
const status = ref<'idle' | 'pending' | 'success' | 'error'>('idle')
const agenda = shallowRef<HomeCalendarPreview>()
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

const { isSupported, stop } = useIntersectionObserver(calendar, (entries) => {
  if (entries.some(entry => entry.isIntersecting)) {
    stop()
    void loadAgenda()
  }
})

onMounted(() => {
  if (window.location.hash === '#training' || !isSupported.value) {
    void loadAgenda()
  }
})
onUnmounted(() => controller.abort())
</script>

<template>
  <div ref="calendar" :aria-busy="status === 'pending'">
    <HomeCalendarAgenda v-if="agenda" :events="agenda.events" :today="today" />
    <div v-else-if="status === 'error'" class="space-y-2">
      <p role="status" class="text-sm text-muted">
        Die Termine sind gerade nicht verfügbar.
      </p>
      <ULink :to="HOME_CALENDAR_EMBED" external class="text-sm text-primary underline">
        Vereinskalender in Google öffnen
      </ULink>
    </div>
    <USkeleton v-else class="h-40" aria-hidden="true" />
  </div>
</template>
