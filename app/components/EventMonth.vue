<script setup lang="ts">
// Date-only keys are supplied in the host's local calendar. UTC below is
// only used for calendar arithmetic, independent of the browser time zone.
const props = defineProps<{
  events: { id: string, date: string, label: string }[]
  today: string
  date: string
  min: string
  max: string
}>()
const emit = defineEmits<{ select: [date: string] }>()
const grid = useTemplateRef('grid')
const month = computed(() => props.date.slice(0, 7))
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeZone: 'UTC' })
const monthLabel = computed(() => monthFormat.format(Date.parse(props.date)))
const previewLimit = 2
const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function shift(key: string, days: number, months = 0) {
  const date = new Date(key)
  date.setUTCMonth(date.getUTCMonth() + months, date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const start = computed(() => `${month.value}-01`)
const days = computed(() => {
  const offset = (new Date(start.value).getUTCDay() + 6) % 7
  const count = new Date(shift(start.value, -1, 1)).getUTCDate()
  return Array.from({ length: count }, (_, i) => {
    const key = shift(start.value, i)
    const events = props.events.filter(event => event.date === key)
    const previews = events.slice(0, previewLimit)
    const more = events.length - previews.length
    return {
      key,
      previews,
      more,
      column: i === 0 ? offset + 1 : undefined,
      label: [dayFormat.format(Date.parse(key)), ...previews.map(event => event.label), more ? `+${more} weitere` : ''].filter(Boolean).join(', '),
    }
  })
})

function moveMonth(direction: number) {
  const first = shift(start.value, 0, direction)
  const dates = props.events.filter(event => event.date.startsWith(first.slice(0, 7)))
  emit('select', (direction > 0 ? dates[0] : dates.at(-1))?.date ?? first)
}

function navigate(event: KeyboardEvent) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
  if (!step || event.altKey || event.ctrlKey || event.metaKey) {
    return
  }
  event.preventDefault()
  const next = shift(props.date, step)
  if (next < props.min || next > props.max) {
    return
  }
  emit('select', next)
}

watch(() => props.date, async (key) => {
  if (grid.value?.contains(document.activeElement)) {
    await nextTick()
    grid.value?.querySelector<HTMLButtonElement>(`[data-date="${key}"]`)?.focus()
  }
})
</script>

<template>
  <section aria-label="Monatskalender" class="min-w-0">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 aria-live="polite" class="type-functional text-lg font-semibold text-highlighted">
        {{ monthLabel }}
      </h2>
      <div class="flex items-center gap-1">
        <UButton color="neutral" variant="outline" label="Heute" @click="emit('select', today)" />
        <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-left" aria-label="Vorheriger Monat" :disabled="month <= min.slice(0, 7)" @click="moveMonth(-1)" />
        <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-right" aria-label="Nächster Monat" :disabled="month >= max.slice(0, 7)" @click="moveMonth(1)" />
      </div>
    </div>
    <div ref="grid" role="group" :aria-label="monthLabel" class="grid grid-cols-7 gap-1" @keydown="navigate">
      <span v-for="weekday in weekdays" :key="weekday" aria-hidden="true" class="pb-1 text-center text-xs font-medium text-muted">
        {{ weekday }}
      </span>
      <button
        v-for="(day, i) in days"
        :key="day.key"
        type="button"
        :data-date="day.key"
        :style="{ gridColumnStart: day.column }"
        :tabindex="date === day.key ? 0 : -1"
        :aria-current="day.key === today ? 'date' : undefined"
        :aria-pressed="date === day.key"
        :aria-label="day.label"
        class="flex min-h-11 min-w-0 cursor-pointer flex-col items-center rounded-md py-1 text-sm tabular-nums hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary sm:min-h-20 sm:gap-1 sm:px-1"
        :class="date === day.key ? 'bg-primary/10 ring-1 ring-inset ring-primary' : 'bg-elevated/40'"
        @click="emit('select', day.key)"
      >
        <span class="flex size-6 items-center justify-center rounded-full" :class="{ 'bg-primary font-semibold text-inverted': day.key === today }">{{ i + 1 }}</span>
        <span v-if="day.previews.length" class="flex items-center gap-0.5 sm:w-full sm:flex-col sm:gap-1" aria-hidden="true">
          <span v-for="item in day.previews" :key="item.id" class="size-1 rounded-full bg-primary sm:size-auto sm:w-full sm:truncate sm:rounded sm:bg-primary/10 sm:px-1 sm:py-0.5 sm:text-xs sm:font-medium sm:text-highlighted">
            <span class="hidden sm:inline">{{ item.label }}</span>
          </span>
          <span v-if="day.more" class="text-xs font-medium text-primary">+{{ day.more }}</span>
        </span>
      </button>
    </div>
  </section>
</template>
