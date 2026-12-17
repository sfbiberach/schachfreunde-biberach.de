<script setup lang="ts" generic="Item extends { id: string, date: string, label: string, description?: string }">
// Temporary HEventMonth snapshot for the staging-only Spielplan.
// Source: happydesigns/ui demo Kalender.html (scope 295b5905). The reviewed
// compiled module was restored to typed Vue template form, including scoped styles.
// Local styling for the Spielplan uses compact controls and a soft marker for today.
// Remove this import and file when @happydesigns/ui exports HEventMonth.
import { getDayOfWeek, parseDate, startOfWeek } from '@internationalized/date'

const options = withDefaults(defineProps<{
  month: string
  today: string
  selected?: string
  selectedWeek?: string
  weekNumber?: (start: string) => number
  items: Item[]
  adjacent?: 'blank' | 'muted' | 'selectable'
  fixedWeeks?: boolean
  weekStartsOn?: 0 | 1
  min?: string
  max?: string
  maxVisible?: number | 'all'
  locale?: string
  labels?: Record<'previous' | 'next' | 'today' | 'loading' | 'error' | 'empty' | 'pick' | 'help', string> & {
    week?: string
    count: (value: number) => string
    more: (value: number) => string
  }
  state?: 'ready' | 'loading' | 'error'
}>(), {
  adjacent: 'blank',
  fixedWeeks: false,
  weekStartsOn: 1,
  maxVisible: 2,
  locale: 'en',
  state: 'ready',
  labels: () => ({
    previous: 'Previous month',
    next: 'Next month',
    today: 'Today',
    loading: 'Loading events\u2026',
    error: 'Unable to load events.',
    empty: 'No events for this day.',
    pick: 'Select a day.',
    help: 'Arrow keys change the day. Home and End move to the week boundaries. Page Up and Page Down change the month, or the year with Shift.',
    count: (e: number) => e === 1 ? '1 event' : `${e} events`,
    more: (e: number) => `+${e} more`,
  }),
})
const send = defineEmits<{ 'update:month': [month: string], 'select': [day: string, toggle?: boolean], 'selectWeek': [start: string] }>()

function formatDate(key: string, locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(parseDate(key).toDate('UTC'))
}
function inRange(key: string, min?: string, max?: string) {
  return (!min || key >= min) && (!max || key <= max)
}
function monthRows(month: string, firstDay: number, fixed: boolean) {
  const first = parseDate(`${month}-01`)
  const start = startOfWeek(first, 'en', firstDay === 1 ? 'mon' : 'sun')
  const length = first.calendar.getDaysInMonth(first)
  const weeks = fixed ? 6 : Math.ceil((first.compare(start) + length) / 7)
  return Array.from({ length: weeks }, (s, l) => Array.from({ length: 7 }, (u, c) => {
    const d = start.add({ days: l * 7 + c })
    return {
      key: d.toString(),
      number: d.day,
      outside: d.month !== first.month,
    }
  }))
}
function groupItems(items: Item[]) {
  const byDate = new Map<string, Item[]>()
  for (const item of items) {
    const group = byDate.get(item.date)
    if (group) {
      group.push(item)
    }
    else {
      byDate.set(item.date, [item])
    }
  }
  return byDate
}
function shiftMonth(month: string, amount: number) {
  return parseDate(`${month}-01`).add({ months: amount }).toString().slice(0, 7)
}
function moveDay(key: string, direction: string, shift: boolean, firstDay: number) {
  const date = parseDate(key)
  const offset = getDayOfWeek(date, 'en', firstDay === 1 ? 'mon' : 'sun')
  switch (direction) {
    case 'ArrowRight':
      return date.add({ days: 1 }).toString()
    case 'ArrowLeft':
      return date.subtract({ days: 1 }).toString()
    case 'ArrowDown':
      return date.add({ weeks: 1 }).toString()
    case 'ArrowUp':
      return date.subtract({ weeks: 1 }).toString()
    case 'Home':
      return date.subtract({ days: offset }).toString()
    case 'End':
      return date.add({ days: 6 - offset }).toString()
    case 'PageUp':
      return date.subtract({ months: shift ? 12 : 1 }).toString()
    case 'PageDown':
      return date.add({ months: shift ? 12 : 1 }).toString()
  }
}
const id = useId()
const grid = useTemplateRef<HTMLElement>('grid')
const detail = useTemplateRef<HTMLElement>('detail')
const monthName = computed(() => formatDate(`${options.month}-01`, options.locale, {
  month: 'long',
  year: 'numeric',
}))
const weeks = computed(() => monthRows(options.month, options.weekStartsOn, options.fixedWeeks))
const weekdays = computed(() => weeks.value[0]!.map(({
  key: _,
}) => ({
  full: formatDate(_, options.locale, {
    weekday: 'long',
  }),
  short: formatDate(_, options.locale, {
    weekday: 'short',
  }).replace(/\.$/u, ''),
})))
const groups = computed(() => groupItems(options.state === 'ready' ? options.items : []))
const limit = computed(() => options.maxVisible === 'all' ? Infinity : Number.isFinite(options.maxVisible) ? Math.max(1, Math.floor(options.maxVisible)) : 2)
const allowed = (key: string) => inRange(key, options.min, options.max)
const selected = computed(() => options.selected?.startsWith(`${options.month}-`) && allowed(options.selected) ? options.selected : undefined)
const detailDate = computed(() => selected.value ?? options.selectedWeek)
// Keyboard navigation moves a single tab stop independently of the selected day.
const cursor = ref<string>()
const tabStop = computed(() => cursor.value ?? selected.value ?? (options.today.startsWith(`${options.month}-`) && allowed(options.today) ? options.today : undefined) ?? weeks.value.flat().find(_ => !_.outside && allowed(_.key))?.key)
const dayFormat = computed(() => new Intl.DateTimeFormat(options.locale, {
  dateStyle: 'full',
  calendar: 'gregory',
  timeZone: 'UTC',
}))
const rows = computed(() => weeks.value.map(_ => _.map((day) => {
  const disabled = !allowed(day.key) || (day.outside && options.adjacent === 'muted')
  const blank = day.outside && options.adjacent === 'blank'
  const items = blank || disabled ? [] : groups.value.get(day.key) ?? []
  const visible = items.slice(0, limit.value)
  const hidden = items.length - visible.length
  const label = [dayFormat.value.format(Date.parse(day.key))]
  if (options.state === 'ready' && items.length) {
    label.push(options.labels.count(items.length), ...visible.map(item => item.description || item.label))
    if (hidden) {
      label.push(options.labels.more(hidden))
    }
  }
  return { ...day, blank, disabled, visible, hidden, count: items.length, label: label.join(', ') }
})))
const previous = computed(() => shiftMonth(options.month, -1))
const next = computed(() => shiftMonth(options.month, 1))

function allowedMonth(key: string) {
  return inRange(key, options.min?.slice(0, 7), options.max?.slice(0, 7))
}

// Week numbers belong to the same keyboard grid as the days.
function onWeekKey(event: KeyboardEvent) {
  const row = (event.currentTarget as HTMLElement).closest('tr')
  if (!row || event.altKey || event.ctrlKey || event.metaKey) {
    return
  }
  const first = row.querySelector<HTMLButtonElement>('td button:enabled')
  const adjacent = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    adjacent?.querySelector<HTMLButtonElement>('th button')?.focus()
  }
  else if (event.key === 'ArrowRight' || event.key === 'Home') {
    event.preventDefault()
    first?.focus()
  }
  else if (event.key === 'ArrowLeft' && first?.dataset.date) {
    onKey(event, first.dataset.date)
  }
}

function onKey(event: KeyboardEvent, day: string) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) {
    return
  }
  if (options.weekNumber && event.key === 'ArrowLeft') {
    const row = (event.currentTarget as HTMLElement).closest('tr')
    if (row && row.querySelector('td button:enabled') === event.currentTarget) {
      event.preventDefault()
      row.querySelector<HTMLButtonElement>('th button')?.focus()
      return
    }
  }
  const target = moveDay(day, event.key, event.shiftKey, options.weekStartsOn)
  if (target) {
    event.preventDefault()
    if (allowed(target)) {
      cursor.value = target
      const month = target.slice(0, 7)
      if (month !== options.month) {
        send('update:month', month)
      }
    }
  }
}

async function focusDay() {
  await nextTick()
  if (document.activeElement === document.body || grid.value?.contains(document.activeElement)) {
    grid.value?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
  }
}

watch(() => options.month, (month) => {
  if (cursor.value?.slice(0, 7) !== month) {
    cursor.value = undefined
  }
})
watch([tabStop, () => options.month, () => options.weekStartsOn, () => options.fixedWeeks], () => {
  if (grid.value?.contains(document.activeElement)) {
    void focusDay()
  }
})
watch(() => options.state, (_, before) => {
  if (before !== 'ready' && detail.value?.contains(document.activeElement)) {
    void focusDay()
  }
})
</script>

<template>
  <div class="h-month">
    <section class="month-panel" :aria-labelledby="`${id}-month`">
      <header class="month-head">
        <h2 :id="`${id}-month`" aria-live="polite" aria-atomic="true">
          {{ monthName }}
        </h2>
        <div class="month-buttons">
          <UButton color="neutral" variant="ghost" size="sm" class="hover:bg-accented/75 focus-visible:outline-inverted" :disabled="!allowed(today)" @click="cursor = today; send('select', today)">
            {{ labels.today }}
          </UButton>
          <UButton color="neutral" variant="ghost" size="sm" class="hover:bg-accented/75 focus-visible:outline-inverted" icon="i-lucide-chevron-left" :aria-label="labels.previous" :aria-disabled="!allowedMonth(previous)" @click="allowedMonth(previous) && send('update:month', previous)" />
          <UButton color="neutral" variant="ghost" size="sm" class="hover:bg-accented/75 focus-visible:outline-inverted" icon="i-lucide-chevron-right" :aria-label="labels.next" :aria-disabled="!allowedMonth(next)" @click="allowedMonth(next) && send('update:month', next)" />
        </div>
      </header>
      <p :id="`${id}-help`" class="sr-only">
        {{ labels.help }}
      </p>
      <table ref="grid" role="grid" :aria-labelledby="`${id}-month`" :aria-describedby="`${id}-help`" :aria-busy="state === 'loading'">
        <thead>
          <tr>
            <th v-if="weekNumber" class="week" scope="col" :aria-label="labels.week">
              KW
            </th>
            <th v-for="weekday in weekdays" :key="weekday.full" scope="col" :aria-label="weekday.full">
              {{ weekday.short }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="week in rows" :key="week[0]!.key" :data-selected-week="selectedWeek === week[0]!.key || undefined">
            <th v-if="weekNumber" scope="row" class="week">
              <button
                type="button" tabindex="-1"
                :aria-label="`${labels.week} ${weekNumber(week[0]!.key)}`"
                :aria-pressed="selectedWeek === week[0]!.key"
                @keydown="onWeekKey"
                @click="send('selectWeek', week[0]!.key)"
              >
                {{ weekNumber(week[0]!.key) }}
              </button>
            </th>
            <td
              v-for="day in week" :key="day.key" role="gridcell"
              :data-outside="day.outside || undefined"
              :aria-selected="!day.disabled && !day.blank ? selected === day.key : undefined"
              :aria-disabled="day.disabled || day.blank || undefined"
            >
              <button
                v-if="!day.blank" :data-date="day.key" :disabled="day.disabled" type="button"
                :tabindex="tabStop === day.key ? 0 : -1"
                :aria-label="day.label" :aria-current="today === day.key ? 'date' : undefined"
                @focus="cursor = day.key"
                @click="send('select', day.key, true)" @keydown="onKey($event, day.key)"
              >
                <span class="day-number">{{ day.number }}</span>
                <span v-if="day.count" class="compact-count" aria-hidden="true">
                  <slot name="compact" :count="day.count" :hidden="day.hidden" :visible="day.visible">
                    <span class="count-dot" />{{ day.count }}
                  </slot>
                </span>
                <span v-for="item in day.visible" :key="item.id" class="month-item" aria-hidden="true">
                  <slot name="item" :item="item">{{ item.label }}</slot>
                </span>
                <span v-if="day.hidden" class="overflow-count" aria-hidden="true">{{ labels.more(day.hidden) }}</span>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <div ref="detail" class="month-detail" :aria-live="state === 'ready' ? undefined : 'polite'">
      <template v-if="state === 'ready'">
        <slot v-if="detailDate" name="detail" :date="detailDate" :items="groups.get(detailDate) ?? []">
          <h2>{{ formatDate(detailDate, locale, { dateStyle: 'full' }) }}</h2>
          <ul v-if="groups.has(detailDate)">
            <li v-for="item in groups.get(detailDate)" :key="item.id">
              {{ item.description || item.label }}
            </li>
          </ul>
          <p v-else>
            {{ labels.empty }}
          </p>
        </slot>
        <slot v-else name="overview" :month-label="monthName">
          <p>{{ labels.pick }}</p>
        </slot>
      </template>
      <slot v-else name="notice" :state="state" :message="labels[state]">
        <p>{{ labels[state] }}</p>
      </slot>
    </div>
  </div>
</template>

<style scoped>
.h-month { flex-wrap:wrap; align-items:baseline; gap:1.25rem; display:flex }
.month-detail,.month-panel { border:1px solid var(--ui-border); background:var(--ui-bg); overflow-wrap:anywhere; border-radius:1.1rem; min-width:0 }
.month-panel { flex:2 44rem; overflow:hidden; container-type:inline-size }
.month-detail { flex:19rem; padding:clamp(1rem,1.7vw,1.45rem) }
.month-buttons,.month-head { align-items:center; gap:.25rem; display:flex }
.month-head { flex-wrap:wrap; justify-content:space-between; padding:1.08rem 1.3rem .9rem }
h2 { color:var(--ui-text-highlighted); letter-spacing:-.025em; font-size:1.24rem; font-weight:650 }
/* Expand only the touch target into the gap, not the visible controls. */
@media (any-pointer:coarse) {
.month-buttons { gap:.5rem }
.month-buttons :deep(button) { position:relative }
.month-buttons :deep(button)::after { content:""; position:absolute; inset:-.25rem }
}
.month-buttons :deep([aria-disabled=true]) { opacity:.4; cursor:default }
table { table-layout:fixed; border-spacing:0; border-collapse:separate; width:100% }
th { text-align:left; color:var(--ui-text-toned); padding:.35rem 0 .6rem 1rem; font-size:.78rem; font-weight:550 }
td { vertical-align:top; border-top:1px solid var(--ui-border); height:6rem }
td+td,th+td { border-left:1px solid var(--ui-border) }
th.week { width:3rem; padding-inline:0; text-align:center; color:var(--ui-text-muted) }
tbody th.week { padding:0; height:1px; border-top:1px solid var(--ui-border) }
.week button { width:100%; height:100%; cursor:pointer; font-variant-numeric:tabular-nums }
@media (hover:hover) {
.week button:hover:not(:focus-visible) { color:var(--ui-text-highlighted); text-decoration:underline }
}
.week button[aria-pressed=true] { color:var(--ui-text-highlighted); background:var(--ui-bg-elevated) }
.week button:focus-visible { outline:3px solid var(--ui-text-highlighted); outline-offset:-4px; border-radius:.6rem }
tr[data-selected-week] { outline:2px solid var(--ui-text-muted); outline-offset:-2px }
td[data-outside] { background:var(--ui-bg-muted) }
td button { cursor:pointer; font-variant-numeric:tabular-nums; width:100%; height:100%; color:var(--ui-text-highlighted); flex-direction:column; align-items:flex-start; gap:.2rem; padding:.4rem .32rem .3rem; font-size:.86rem; display:flex }
@media (hover:hover) {
td:not([aria-selected=true]) button:hover:enabled:not(:focus-visible) { outline:2px solid color-mix(in oklab,var(--ui-text-muted) 40%,transparent); outline-offset:-4px; border-radius:.6rem }
}
td button:disabled { cursor:default; color:var(--ui-text-muted) }
td[data-outside] button:enabled { color:var(--ui-text-toned) }
td[aria-selected=true] button,td button:focus-visible { outline:2px solid var(--ui-text-muted); outline-offset:-4px; border-radius:.6rem }
td button:focus-visible { outline:3px solid var(--ui-text-highlighted) }
td[aria-selected=true] button:focus-visible .day-number { text-decoration:underline; text-underline-offset:.15em }
.day-number { place-items:center; width:1.64rem; height:1.64rem; font-weight:520; display:grid }
[aria-current=date] .day-number { background:var(--ui-bg-accented); color:var(--ui-text-highlighted); border-radius:calc(var(--ui-radius) * 1.5); font-weight:650 }
.month-item,.overflow-count { text-align:left; text-overflow:ellipsis; white-space:nowrap; border-radius:.32rem; width:100%; max-width:100%; font-size:.745rem; font-weight:560; line-height:1.24rem; display:block; overflow:hidden }
.month-item { background:var(--ui-bg-elevated) }
.overflow-count { color:var(--ui-text-toned); padding-left:.32rem }
.compact-count { display:none }
@container (width<=41rem) { .month-item,.overflow-count { display:none }
.compact-count { color:var(--ui-text-toned); align-items:center; gap:.2rem; font-size:.7rem; font-weight:620; line-height:1; display:inline-flex }
.count-dot { background:var(--ui-primary); border-radius:99px; width:.32rem; height:.32rem }
td { height:3.63rem }
td button { align-items:center; gap:.23rem; padding:.27rem 0 }
.month-head { padding:.8rem .85rem .65rem }
h2 { font-size:1.05rem }
th.week { width:12.5% }
th { text-align:center; padding:.3rem 0 .48rem }
 }
@media (forced-colors:active) { td[aria-selected=true] button { border:2px solid highlight }
[aria-current=date] .day-number { outline:1px solid buttontext }
 }
</style>
