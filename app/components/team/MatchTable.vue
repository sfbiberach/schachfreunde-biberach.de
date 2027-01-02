<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { LeagueMatch } from '~~/shared/types/league'
import { useDocumentVisibility } from '@vueuse/core'

type MatchRow = LeagueMatch & {
  own?: string
  teamPath?: string
  homeLabel?: string
  awayLabel?: string
}

const props = defineProps<{ matches: MatchRow[], season: string, teamName?: string, nextId?: string, selectedId?: string, targeted?: boolean, pageScroll?: boolean, earlier?: number }>()
const emit = defineEmits<{ showEarlier: [] }>()
const matches = computed(() => props.matches)
const owner = (match: MatchRow) => props.teamName ?? match.own ?? ''

const now = shallowRef(new Date())
const today = computed(() => getBerlinDateKey(now.value))
const nextMatchId = computed(() => props.targeted ? undefined : props.teamName ? nextLeagueMatchId(matches.value, now.value) : props.nextId)
const visibility = useDocumentVisibility()

// Advance the marker at minute boundaries without polling nuLiga or ticking in a hidden tab.
onMounted(() => watch([visibility, matches], ([state], _, onCleanup) => {
  if (!props.teamName || state !== 'visible') {
    return
  }
  let timer: ReturnType<typeof setTimeout>
  function tick() {
    now.value = new Date()
    if (nextMatchId.value) {
      timer = setTimeout(tick, 60_000 - now.value.getTime() % 60_000)
    }
  }
  tick()
  onCleanup(() => clearTimeout(timer))
}, { immediate: true }))

function rowClass(id: string) {
  if (id === props.selectedId) {
    return '[&>td:first-child]:shadow-[inset_2px_0_var(--ui-primary)]'
  }
  return id === nextMatchId.value ? currentLeagueRowClass : ''
}

const compactDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Berlin',
})

function formatCompactDate(date: string) {
  return compactDateFormatter.format(new Date(`${date}T12:00:00Z`))
}

const matchColumns = computed(() => {
  const date: TableColumn<MatchRow> = {
    accessorKey: 'date',
    header: 'Termin',
    meta: { class: props.teamName
      ? { th: 'w-14.5 max-sm:px-1.5 sm:w-24 md:w-62', td: 'max-sm:px-1.5' }
      : { th: 'w-17 min-[22.5rem]:w-23 sm:w-37 md:w-62' } },
  }
  const pairing: TableColumn<MatchRow> = { id: 'pairing', header: 'Begegnung' }
  const round: TableColumn<MatchRow> = {
    accessorKey: 'round',
    header: 'Runde',
    meta: { class: props.teamName
      ? { th: 'w-8.5 text-center max-sm:px-1.5 sm:w-16 md:w-20', td: 'text-center tabular-nums wrap-anywhere max-sm:px-1.5' }
      : { th: 'hidden md:table-cell w-20', td: 'hidden md:table-cell' } },
  }
  const result: TableColumn<MatchRow> = {
    accessorKey: 'result',
    header: 'Ergebnis',
    meta: { class: { th: 'w-22 text-center sm:w-30 md:w-44 md:text-left', td: 'text-left' } },
  }

  return props.teamName ? [round, date, pairing, result] : [date, pairing, round, result]
})

const matchScores = computed(() => new Map(matches.value.flatMap((match) => {
  if (!match.result) {
    return []
  }
  const points = splitLeagueScore(match.result)
  return [[match.id, { ...points, label: match.result, own: ownScoreSide(match, owner(match)) }] as const]
})))

const matchOutcomes = computed(() => new Map(matches.value.map(match =>
  [match.id, leagueOutcomeBadge(match, owner(match))] as const)))

// Paint one rounded surface across the relative header row. The sticky thead
// underneath stays opaque so scrolling rows cannot show through the corners.
const mobileHeaderSurface = [
  'first:before:pointer-events-none first:before:absolute first:before:inset-0 first:before:-z-1',
  'first:before:rounded-t-lg first:before:border first:before:border-b-0 first:before:border-default first:before:bg-elevated/50',
]
</script>

<template>
  <UCard variant="subtle" :class="{ 'overflow-clip': !teamName, 'ring-inset': pageScroll }" :ui="{ body: 'p-0 sm:p-0' }">
    <UTable
      v-bind="teamName ? teamTableRegion('matches-heading') : { 'id': 'schedule-list', 'role': 'region', 'aria-label': 'Begegnungen im Spielplan', 'tabindex': pageScroll ? undefined : 0 }"
      :sticky="teamName ? false : 'header'"
      :data="matches"
      :columns="matchColumns"
      :get-row-id="match => match.id"
      :meta="{ class: { tr: row => rowClass(row.original.id) } }"
      :ui="{
        root: teamName ? undefined : pageScroll ? 'overflow-visible [overflow-anchor:none]' : 'max-h-[60svh] scroll-pt-12 scroll-mt-(--ui-header-height) focus-visible:-outline-offset-3',
        thead: ['bg-default', !teamName && 'backdrop-blur-none max-md:top-[calc(var(--ui-header-height)+var(--schedule-toolbar))]'],
        base: teamName ? 'w-full min-w-[22rem] table-fixed' : 'w-full min-w-72 table-fixed',
        separator: leagueTableSeparator,
        tr: 'relative has-[a]:hover:bg-elevated/50 not-has-[#selected-fixture]:focus-within:bg-elevated/50',
        th: ['px-2 py-3 text-xs sm:px-4 sm:text-sm', pageScroll ? mobileHeaderSurface : 'bg-elevated/50'],
        td: 'px-2 py-3 align-top whitespace-normal sm:px-4 md:align-middle',
      }"
      :caption="`Spielplan der Saison ${season}`"
    >
      <template v-if="earlier" #body-top>
        <tr>
          <td colspan="3" class="p-1 text-center">
            <UButton
              label="Ältere Spiele anzeigen"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="emit('showEarlier')"
            />
          </td>
        </tr>
      </template>

      <template v-if="teamName" #round-header>
        <span class="max-md:sr-only">Runde</span>
        <span aria-hidden="true" class="md:hidden">Rd.</span>
      </template>

      <template #date-cell="{ row }">
        <div class="flex flex-wrap gap-x-1.5 gap-y-0.5 md:items-baseline md:gap-2">
          <time
            :id="row.original.id === selectedId ? 'selected-fixture' : !teamName && row.original.id === nextMatchId ? 'next-fixture' : undefined"
            :tabindex="row.original.id === selectedId || (!teamName && row.original.id === nextMatchId) ? -1 : undefined"
            :aria-current="row.original.id === selectedId ? 'true' : undefined"
            :datetime="row.original.date"
            class="scroll-mt-24 whitespace-nowrap font-medium text-highlighted max-md:w-full"
            :class="row.original.id === selectedId ? 'outline-hidden' : 'focus-visible:outline-primary'"
          >
            <span class="md:hidden">{{ formatCompactDate(row.original.date) }}</span>
            <span class="hidden md:inline">{{ formatLeagueDate(row.original.date) }}</span>
          </time>
          <span v-if="row.original.time && row.original.time !== '00:00'" class="text-xs whitespace-nowrap text-muted tabular-nums">{{ row.original.time }}<span class="hidden md:inline"> Uhr</span></span>
          <span v-if="!teamName && row.original.round" class="text-xs md:hidden">Rd. {{ row.original.round }}</span>
        </div>
      </template>

      <template #pairing-cell="{ row }">
        <span v-if="row.original.id === selectedId" class="sr-only">Ausgewählte Begegnung: </span>
        <template v-if="row.original.id === nextMatchId">
          <span v-if="row.original.date === today" class="block text-xs font-medium text-toned sm:me-2 sm:inline">Heute</span>
          <span v-else class="sr-only">Nächstes Spiel: </span>
        </template>
        <ULink
          as="span"
          :to="row.original.teamPath || row.original.reportUrl"
          :prefetch="false"
          :raw="!row.original.teamPath && !row.original.reportUrl"
          :target="row.original.teamPath ? undefined : '_blank'"
          :rel="row.original.teamPath ? undefined : 'noopener noreferrer'"
          class="inline-block max-w-full text-pretty wrap-anywhere"
          :class="[
            (row.original.teamPath || row.original.reportUrl) && 'after:absolute after:inset-0 focus-visible:outline-primary',
            !row.original.teamPath && 'scroll-mt-24',
            pageScroll && 'scroll-mt-[calc(var(--ui-header-height)+var(--schedule-toolbar)+4rem)]',
          ]"
        >
          <span class="block sm:inline" :class="{ 'font-semibold text-highlighted': row.original.home === owner(row.original) }">{{ row.original.homeLabel ?? row.original.home }}</span>
          <span class="mx-1 hidden text-muted sm:inline">–</span>
          <span class="block sm:inline" :class="{ 'font-semibold text-highlighted': row.original.away === owner(row.original) }">{{ row.original.awayLabel ?? row.original.away }}</span>
          <span v-if="row.original.teamPath" class="sr-only"> · Zur Mannschaft</span>
          <span v-else-if="row.original.reportUrl" class="sr-only"> · Spielbericht bei nuLiga öffnen (neuer Tab)</span>
        </ULink>
      </template>

      <template #round-cell="{ row }">
        {{ row.original.round || '–' }}
      </template>

      <template #result-cell="{ row }">
        <div
          class="grid justify-items-center gap-x-3 gap-y-1 md:grid-cols-[3.5rem_auto] md:items-center md:justify-items-start"
        >
          <span class="inline-grid grid-cols-[2.75ch_1ch_2.75ch] items-baseline text-center text-sm leading-5 font-normal whitespace-nowrap text-highlighted tabular-nums">
            <span v-if="!row.original.result" class="col-start-2 text-muted">
              <span aria-hidden="true" class="block">–</span>
              <span class="sr-only">Ausstehend</span>
            </span>
            <template v-else-if="matchScores.get(row.original.id)?.home && matchScores.get(row.original.id)?.away">
              <span class="justify-self-end" :class="{ 'font-semibold': matchScores.get(row.original.id)?.own === 'home' }">{{ matchScores.get(row.original.id)?.home }}</span>
              <span>:</span>
              <span class="justify-self-start" :class="{ 'font-semibold': matchScores.get(row.original.id)?.own === 'away' }">{{ matchScores.get(row.original.id)?.away }}</span>
            </template>
            <span v-else class="col-span-3">{{ matchScores.get(row.original.id)?.label }}</span>
          </span>
          <UBadge
            v-if="matchOutcomes.get(row.original.id)"
            v-bind="matchOutcomes.get(row.original.id)"
            size="sm"
            class="px-1 text-xs font-semibold md:col-start-2 md:justify-self-start"
          />
        </div>
      </template>
    </UTable>
  </UCard>
</template>
