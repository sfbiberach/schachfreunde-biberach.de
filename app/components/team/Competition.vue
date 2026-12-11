<script setup lang="ts">
import type { TableColumn, TabsItem } from '@nuxt/ui'
import type { LeagueMatch, LeaguePlayer, LeagueTeamSnapshot } from '../../../shared/types/league'

const props = defineProps<{
  team: LeagueTeamSnapshot
  refreshing?: boolean
}>()

const route = useRoute()
const today = getBerlinDateKey()
const matches = computed(() => props.team.matches.toSorted((left, right) =>
  left.date.localeCompare(right.date)
  || (left.time ?? '24:00').localeCompare(right.time ?? '24:00')
  || (left.round ?? '').localeCompare(right.round ?? '', 'de', { numeric: true })
  || left.id.localeCompare(right.id),
))
const nextMatchId = computed(() => matches.value.find(match => match.status === 'scheduled' && !match.result && match.date >= today)?.id)
const compactDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Berlin',
})

function formatCompactDate(date: string) {
  return compactDateFormatter.format(new Date(`${date}T12:00:00Z`))
}
const starters = computed(() => props.team.players.filter(player => player.role === 'starter'))
const reserves = computed(() => props.team.players.filter(player => player.role === 'reserve'))

const tabItems = computed<TabsItem[]>(() => [
  {
    label: 'Spiele',
    icon: 'i-ph-calendar-duotone',
    value: 'matches',
    slot: 'matches',
    badge: props.team.matches.length,
  },
  {
    label: 'Aufstellung',
    icon: 'i-ph-users-three-duotone',
    value: 'lineup',
    slot: 'lineup',
    badge: props.team.players.length,
  },
])

const activeTab = computed<string | number>({
  get: () => route.query.bereich === 'aufstellung' ? 'lineup' : 'matches',
  set: (value) => {
    void navigateTo({
      query: {
        ...route.query,
        bereich: value === 'lineup' ? 'aufstellung' : undefined,
      },
    }, { replace: true })
  },
})

const matchColumns: TableColumn<LeagueMatch>[] = [
  {
    accessorKey: 'date',
    header: 'Termin',
    meta: { class: { th: 'w-17 sm:w-37 md:w-62' } },
  },
  { id: 'pairing', header: 'Begegnung' },
  {
    accessorKey: 'round',
    header: 'Runde',
    meta: { class: { th: 'hidden md:table-cell w-20', td: 'hidden md:table-cell' } },
  },
  {
    accessorKey: 'result',
    header: 'Ergebnis',
    meta: { class: { th: 'w-22 text-left sm:w-30 md:w-44', td: 'text-left' } },
  },
]

const matchScores = computed(() => new Map(matches.value.flatMap((match) => {
  if (!match.result) {
    return []
  }
  const parts = match.result.split(':').map(part => part.trim().replace(/[,.]0+$/u, '').replace('.', ','))
  return [[match.id, { label: parts.join(':'), home: parts.length === 2 ? parts[0] : undefined, away: parts[1] }] as const]
})))

const outcomeColors = { Sieg: 'success', Remis: 'neutral', Niederlage: 'error' } as const

const matchOutcomes = computed(() => new Map(matches.value.map((match) => {
  const score = match.result?.match(/^\s*(\d+(?:[,.]\d+)?)\s*:\s*(\d+(?:[,.]\d+)?)\s*$/u)
  const isHome = match.home === props.team.team.name
  const isAway = match.away === props.team.team.name
  if (!score?.[1] || !score[2] || isHome === isAway) {
    return [match.id, undefined]
  }

  const homePoints = Number(score[1].replace(',', '.'))
  const awayPoints = Number(score[2].replace(',', '.'))
  if (homePoints === awayPoints) {
    return [match.id, 'Remis'] as const
  }
  return [match.id, (isHome ? homePoints > awayPoints : awayPoints > homePoints) ? 'Sieg' : 'Niederlage'] as const
})))

const playerColumns: TableColumn<LeaguePlayer>[] = [
  { accessorKey: 'board', header: 'Brett', meta: { class: { th: 'w-20', td: 'font-medium' } } },
  { accessorKey: 'name', header: 'Spieler' },
  { accessorKey: 'rating', header: 'DWZ', meta: { class: { th: 'text-right w-24', td: 'text-right' } } },
  {
    accessorKey: 'appearances',
    header: 'Einsätze',
    meta: { class: { th: 'hidden sm:table-cell text-right w-24', td: 'hidden sm:table-cell text-right' } },
  },
  {
    accessorKey: 'boardPoints',
    header: 'Brettpunkte',
    meta: { class: { th: 'hidden md:table-cell text-right w-32', td: 'hidden md:table-cell text-right' } },
  },
]
</script>

<template>
  <div class="not-prose space-y-8">
    <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0', footer: 'py-3 sm:py-3' }">
      <dl class="grid grid-cols-2 divide-x divide-y divide-default sm:grid-cols-4 sm:divide-y-0">
        <div class="space-y-1 p-4 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-trophy-duotone" class="size-4 shrink-0" />
            Liga
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.team.competition ?? 'Mannschaftswettbewerb' }}
          </dd>
        </div>
        <div class="space-y-1 p-4 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-calendar-blank-duotone" class="size-4 shrink-0" />
            Saison
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.season }}
          </dd>
        </div>
        <div class="space-y-1 p-4 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-users-three-duotone" class="size-4 shrink-0" />
            Spieler
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.players.length }}
          </dd>
        </div>
        <div class="space-y-1 p-4 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-calendar-check-duotone" class="size-4 shrink-0" />
            Spiele
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.matches.length }}
          </dd>
        </div>
      </dl>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span role="status" aria-live="polite" class="flex items-center gap-1.5">
            <UIcon v-if="refreshing" name="i-lucide-loader-circle" class="size-4 animate-spin" />
            <span>
              Aktualisiert {{ formatLeagueDateTime(team.fetchedAt) }}<template v-if="refreshing"> · Neue Daten werden geladen</template>
            </span>
          </span>
          <UButton
            :to="team.sourceUrl"
            target="_blank"
            color="neutral"
            variant="link"
            size="sm"
            trailing-icon="i-lucide-external-link"
            label="Quelle: nuLiga"
          />
        </div>
      </template>
    </UCard>

    <UTabs
      v-model="activeTab"
      :items="tabItems"
      variant="link"
      :unmount-on-hide="false"
      :ui="{
        list: 'w-full border-b border-default',
        trigger: 'flex-1 sm:flex-none',
        content: 'pt-8',
      }"
    >
      <template #matches>
        <section aria-labelledby="matches-heading">
          <div class="mb-6">
            <h2 id="matches-heading" class="text-2xl font-bold text-highlighted">
              Spielplan
            </h2>
            <p class="mt-1 text-sm text-muted">
              Saison {{ team.season }}
            </p>
          </div>

          <UCard v-if="matches.length" variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
            <UTable
              :data="matches"
              :columns="matchColumns"
              :get-row-id="match => match.id"
              :meta="{ class: { tr: row => row.original.id === nextMatchId ? 'bg-elevated/65 [&>td:first-child]:shadow-[inset_2px_0_var(--ui-border-accented)]' : '' } }"
              :ui="{
                base: 'w-full table-fixed',
                th: 'px-2 py-3 text-xs sm:px-4 sm:text-sm',
                td: 'px-2 py-3 align-top whitespace-normal sm:px-4 md:align-middle',
              }"
              :caption="`Spielplan der Saison ${team.season}`"
            >
              <template #date-cell="{ row }">
                <div class="flex flex-col gap-0.5 md:flex-row md:items-baseline md:gap-2">
                  <time :datetime="row.original.date" class="whitespace-nowrap font-medium text-highlighted">
                    <span class="md:hidden">{{ formatCompactDate(row.original.date) }}</span>
                    <span class="hidden md:inline">{{ formatLeagueDate(row.original.date) }}</span>
                  </time>
                  <span v-if="row.original.time" class="text-xs whitespace-nowrap text-muted tabular-nums">{{ row.original.time }}<span class="hidden md:inline"> Uhr</span></span>
                  <span v-if="row.original.round" class="text-xs md:hidden">Rd. {{ row.original.round }}</span>
                </div>
              </template>

              <template #pairing-cell="{ row }">
                <span v-if="row.original.id === nextMatchId" class="sr-only">Nächstes Spiel: </span>
                <span class="block wrap-break-word sm:inline" :class="row.original.home === team.team.name ? 'font-semibold text-highlighted' : ''">{{ row.original.home }}</span>
                <span class="mx-1 hidden text-muted sm:inline">–</span>
                <span class="block wrap-break-word sm:inline" :class="row.original.away === team.team.name ? 'font-semibold text-highlighted' : ''">{{ row.original.away }}</span>
              </template>

              <template #round-cell="{ row }">
                {{ row.original.round || '–' }}
              </template>

              <template #result-cell="{ row }">
                <div class="grid justify-items-start gap-x-3 gap-y-1 md:grid-cols-[3.5rem_4.25rem] md:items-center">
                  <component
                    :is="row.original.reportUrl ? 'a' : 'span'"
                    v-if="row.original.result"
                    :href="row.original.reportUrl"
                    :target="row.original.reportUrl ? '_blank' : undefined"
                    :rel="row.original.reportUrl ? 'noopener noreferrer' : undefined"
                    :aria-label="row.original.reportUrl ? `Spielbericht bei nuLiga öffnen: ${row.original.home} – ${row.original.away}, ${matchScores.get(row.original.id)?.label}` : undefined"
                    class="inline-grid grid-cols-[2.75ch_auto_2.75ch] items-baseline rounded-xs text-sm leading-5 font-normal whitespace-nowrap text-highlighted tabular-nums"
                    :class="row.original.reportUrl ? '[&>span]:underline-offset-3 hover:[&>span]:underline focus-visible:[&>span]:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' : ''"
                  >
                    <template v-if="matchScores.get(row.original.id)?.home && matchScores.get(row.original.id)?.away">
                      <span class="justify-self-end">{{ matchScores.get(row.original.id)?.home }}</span><span>:</span><span class="justify-self-start">{{ matchScores.get(row.original.id)?.away }}</span>
                    </template>
                    <span v-else class="col-span-3">{{ matchScores.get(row.original.id)?.label }}</span>
                  </component>
                  <UBadge
                    v-if="matchOutcomes.get(row.original.id)"
                    :color="outcomeColors[matchOutcomes.get(row.original.id) ?? 'Remis']"
                    variant="subtle"
                    size="sm"
                    class="md:col-start-2 md:justify-self-start"
                  >
                    {{ matchOutcomes.get(row.original.id) }}
                  </UBadge>
                  <span v-else-if="!row.original.result" class="text-sm text-muted md:col-span-2">
                    <span aria-hidden="true">–</span>
                    <span class="sr-only">Ausstehend</span>
                  </span>
                </div>
              </template>
            </UTable>
          </UCard>

          <UEmpty
            v-else
            icon="i-ph-calendar-blank-duotone"
            title="Keine Spiele verfügbar"
            description="Für diese Mannschaft sind derzeit keine Spieltermine hinterlegt."
          />
        </section>
      </template>

      <template #lineup>
        <section aria-labelledby="lineup-heading">
          <div class="mb-6">
            <h2 id="lineup-heading" class="text-2xl font-bold text-highlighted">
              Mannschaftsaufstellung
            </h2>
            <p class="mt-1 text-sm text-muted">
              Gemeldete Spieler und ihre bisherigen Einsätze.
            </p>
          </div>

          <div class="space-y-8">
            <div v-if="starters.length" class="space-y-3">
              <h3 class="text-lg font-semibold text-highlighted">
                Stammspieler
              </h3>
              <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
                <UTable :data="starters" :columns="playerColumns">
                  <template #rating-cell="{ row }">
                    {{ row.original.rating ?? '–' }}
                  </template>
                  <template #appearances-cell="{ row }">
                    {{ row.original.appearances ?? '–' }}
                  </template>
                  <template #boardPoints-cell="{ row }">
                    {{ row.original.boardPoints ?? '–' }}
                  </template>
                </UTable>
              </UCard>
            </div>

            <div v-if="reserves.length" class="space-y-3">
              <h3 class="text-lg font-semibold text-highlighted">
                Ersatzspieler
              </h3>
              <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
                <UTable :data="reserves" :columns="playerColumns">
                  <template #rating-cell="{ row }">
                    {{ row.original.rating ?? '–' }}
                  </template>
                  <template #appearances-cell="{ row }">
                    {{ row.original.appearances ?? '–' }}
                  </template>
                  <template #boardPoints-cell="{ row }">
                    {{ row.original.boardPoints ?? '–' }}
                  </template>
                </UTable>
              </UCard>
            </div>
          </div>
        </section>
      </template>
    </UTabs>
  </div>
</template>
