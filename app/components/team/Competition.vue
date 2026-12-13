<script setup lang="ts">
import type { TableColumn, TabsItem } from '@nuxt/ui'
import type { LeagueMatch, LeagueTeamSnapshot } from '../../../shared/types/league'
import { useDocumentVisibility } from '@vueuse/core'
import { leaguePosition } from '#shared/constants/league'

const props = defineProps<{
  team: LeagueTeamSnapshot & { groupUrl: string }
  refreshing?: boolean
}>()

const activeTab = defineModel<string | number>({ required: true })
const position = computed(() => leaguePosition(props.team))
const matches = computed(() => props.team.matches.toSorted((left, right) =>
  left.date.localeCompare(right.date)
  || (left.time ?? '24:00').localeCompare(right.time ?? '24:00')
  || (left.round ?? '').localeCompare(right.round ?? '', 'de', { numeric: true })
  || left.id.localeCompare(right.id),
))
const now = shallowRef(new Date())
const today = computed(() => getBerlinDateKey(now.value))
const nextMatchId = computed(() => nextLeagueMatchId(matches.value, now.value))
const visibility = useDocumentVisibility()

// Advance the marker at minute boundaries without polling nuLiga or ticking in a hidden tab.
onMounted(() => watch([visibility, matches], ([state], _, onCleanup) => {
  if (state !== 'visible') {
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

const compactDateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Berlin',
})

function formatCompactDate(date: string) {
  return compactDateFormatter.format(new Date(`${date}T12:00:00Z`))
}

function countBadge(count: number) {
  return { label: String(count), color: 'neutral', variant: 'soft' } as const
}

const tabItems = computed<TabsItem[]>(() => [
  {
    label: 'Spiele',
    icon: 'i-ph-calendar-duotone',
    value: 'matches',
    slot: 'matches',
    badge: countBadge(props.team.matches.length),
  },
  {
    label: 'Aufstellung',
    icon: 'i-ph-users-three-duotone',
    value: 'lineup',
    slot: 'lineup',
    badge: props.team.lineupRestricted ? undefined : countBadge(props.team.players.length),
  },
  {
    label: 'Tabelle',
    icon: 'i-ph-ranking-duotone',
    value: 'standings',
    slot: 'standings',
  },
])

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
  return [[match.id, { label: parts.join(':'), own: ownScoreSide(match, props.team.team.name), home: parts.length === 2 ? parts[0] : undefined, away: parts[1] }] as const]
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
</script>

<template>
  <div class="not-prose space-y-8">
    <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0', footer: 'py-3 sm:py-3' }">
      <dl class="grid grid-cols-2 sm:grid-cols-3">
        <div class="col-span-2 space-y-1 p-4 sm:col-span-1 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-trophy-duotone" class="size-4 shrink-0" />
            Liga
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.team.competition ?? 'Mannschaftswettbewerb' }}
          </dd>
          <dd v-if="position" class="text-sm font-medium text-toned tabular-nums">
            {{ formatLeaguePosition(position) }}
          </dd>
        </div>
        <div class="space-y-1 border-t border-default p-4 sm:border-t-0 sm:border-l sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-users-three-duotone" class="size-4 shrink-0" />
            {{ team.lineupRestricted ? 'Aufstellung' : 'Spieler' }}
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.lineupRestricted ? 'Bei nuLiga mit Anmeldung' : team.players.length }}
          </dd>
        </div>
        <div class="space-y-1 border-t border-l border-default p-4 sm:border-t-0 sm:p-5">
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
        <div class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span role="status" aria-live="polite">
            Stand: <time :datetime="team.fetchedAt">{{ formatLeagueDateTime(team.fetchedAt) }}</time>
            <span v-if="refreshing" class="sr-only"> · Neue Daten werden geladen</span>
          </span>
          <span v-if="team.sourceUrl" class="inline-flex items-center gap-1.5">
            <span aria-hidden="true">·</span>
            <UButton
              :to="team.sourceUrl"
              target="_blank"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-external-link"
              label="nuLiga"
              class="px-0 whitespace-nowrap"
            />
          </span>
          <UIcon v-if="refreshing" name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin" aria-hidden="true" />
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
        trigger: 'flex-auto scroll-mt-24 px-2 sm:flex-none sm:px-3',
        leadingIcon: 'max-sm:hidden',
        content: 'pt-8',
      }"
    >
      <template #matches>
        <section aria-labelledby="matches-heading">
          <div class="mb-6">
            <h2 id="matches-heading" class="text-2xl font-bold text-highlighted">
              Spielplan
            </h2>
          </div>

          <UCard v-if="matches.length" variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
            <UTable
              :data="matches"
              :columns="matchColumns"
              :get-row-id="match => match.id"
              :meta="{ class: { tr: row => row.original.id === nextMatchId ? 'bg-elevated/65 [&>td:first-child]:shadow-[inset_2px_0_var(--ui-border-accented)]' : '' } }"
              :ui="{
                base: 'w-full min-w-72 table-fixed',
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
                  <span v-if="row.original.time && row.original.time !== '00:00'" class="text-xs whitespace-nowrap text-muted tabular-nums">{{ row.original.time }}<span class="hidden md:inline"> Uhr</span></span>
                  <span v-if="row.original.round" class="text-xs md:hidden">Rd. {{ row.original.round }}</span>
                </div>
              </template>

              <template #pairing-cell="{ row }">
                <template v-if="row.original.id === nextMatchId">
                  <span v-if="row.original.date === today" class="block text-xs font-medium text-toned sm:me-2 sm:inline">Heute</span>
                  <span v-else class="sr-only">Nächstes Spiel: </span>
                </template>
                <ULink
                  as="span"
                  :to="row.original.reportUrl"
                  :raw="!row.original.reportUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-block max-w-full text-pretty wrap-anywhere"
                  :class="row.original.reportUrl && 'scroll-mt-24 underline-offset-3 hover:underline focus-visible:underline focus-visible:outline-primary'"
                >
                  <span class="block sm:inline" :class="{ 'font-semibold text-highlighted': row.original.home === team.team.name }">{{ row.original.home }}</span>
                  <span class="mx-1 hidden text-muted sm:inline">–</span>
                  <span class="block sm:inline" :class="{ 'font-semibold text-highlighted': row.original.away === team.team.name }">
                    {{ row.original.away }}<template v-if="row.original.reportUrl">&nbsp;<UIcon name="i-lucide-external-link" class="inline-block size-3.5 align-middle text-primary" aria-hidden="true" /></template>
                  </span>
                  <span v-if="row.original.reportUrl" class="sr-only"> · Spielbericht bei nuLiga öffnen (neuer Tab)</span>
                </ULink>
              </template>

              <template #round-cell="{ row }">
                {{ row.original.round || '–' }}
              </template>

              <template #result-cell="{ row }">
                <div class="grid justify-items-start gap-x-3 gap-y-1 md:grid-cols-[3.5rem_4.25rem] md:items-center">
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
                    :color="outcomeColors[matchOutcomes.get(row.original.id) ?? 'Remis']"
                    variant="subtle"
                    size="sm"
                    class="md:col-start-2 md:justify-self-start"
                  >
                    {{ matchOutcomes.get(row.original.id) }}
                  </UBadge>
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
            <p v-if="!team.lineupRestricted" class="mt-1 text-sm text-muted">
              Gemeldete Spieler und ihre bisherigen Einsätze.
            </p>
          </div>

          <UAlert
            v-if="team.lineupRestricted"
            color="neutral"
            variant="subtle"
            title="Historische Aufstellung bei nuLiga"
            description="Für diese historische Aufstellung verweist nuLiga auf die Anmeldung."
            :actions="[{
              label: 'Bei nuLiga öffnen',
              to: team.sourceUrl,
              target: '_blank',
              color: 'neutral',
              variant: 'outline',
            }]"
          />
          <TeamLineupTable v-else :players="team.players" />
        </section>
      </template>

      <template #standings>
        <section v-if="activeTab === 'standings'" aria-labelledby="standings-heading">
          <h2 id="standings-heading" class="mb-6 text-2xl font-bold text-highlighted">
            Staffeltabelle
          </h2>
          <TeamStandingsTable
            v-if="team.standings?.length"
            :rows="team.standings"
            :team-name="team.team.name"
            :season="team.season"
          />
          <UAlert
            v-else
            color="neutral"
            variant="subtle"
            title="Tabelle derzeit nicht verfügbar"
            :actions="[{
              label: 'Staffel bei nuLiga öffnen',
              to: team.groupUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              color: 'neutral',
              variant: 'outline',
            }]"
          />
        </section>
      </template>
    </UTabs>
  </div>
</template>
