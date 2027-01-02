<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { LeagueStanding } from '../../../shared/types/league'

defineProps<{ rows: LeagueStanding[], teamName: string, season: string }>()

const columns: TableColumn<LeagueStanding>[] = [
  { accessorKey: 'rank', header: 'Rang', meta: { class: { th: 'w-px' } } },
  {
    accessorKey: 'teamName',
    header: 'Mannschaft',
    meta: { class: { th: 'w-full text-left sm:w-1/2', td: 'text-left whitespace-normal text-balance wrap-anywhere' } },
  },
  { accessorKey: 'played', header: 'Sp' },
  { accessorKey: 'matchPoints', header: 'MP' },
  { accessorKey: 'boardPoints', header: 'BP' },
]
</script>

<template>
  <TeamAbbreviations question="Was bedeuten MP und BP?" class="-mt-5 mb-2">
    <strong>MP</strong> steht für Mannschaftspunkte, <strong>BP</strong> für Brettpunkte.
    Im Mannschaftskampf gibt es 2 Mannschaftspunkte für einen Sieg, 1 für ein Remis und 0 für eine Niederlage.
  </TeamAbbreviations>
  <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0', footer: 'hidden sm:block sm:py-3' }">
    <UTable
      v-bind="teamTableRegion('standings-heading')"
      :data="rows"
      :columns="columns"
      :caption="`Offizielle Staffeltabelle der Saison ${season}`"
      :meta="{ class: { tr: row => row.original.teamName === teamName ? currentLeagueRowClass : '' } }"
      :ui="{
        base: 'w-full min-w-[22rem] tabular-nums',
        separator: leagueTableSeparator,
        th: 'px-1.5 py-3 text-right text-xs sm:px-4 sm:text-sm',
        td: 'px-1.5 py-3 text-right sm:px-4',
      }"
    >
      <template #played-header>
        <span class="sm:hidden">Spiele</span>
        <span class="hidden sm:inline">Sp</span>
      </template>
      <template #teamName-cell="{ row }">
        <span v-if="row.original.teamName === teamName" class="font-semibold text-highlighted">
          <span class="sr-only">Eigene Mannschaft: </span>{{ row.original.teamName }}
        </span>
        <template v-else>
          {{ row.original.teamName }}
        </template>
      </template>
    </UTable>
    <template #footer>
      <dl class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <div class="flex gap-1">
          <dt class="font-semibold">
            Sp
          </dt>
          <dd>Spiele</dd>
        </div>
        <div class="flex gap-1">
          <dt class="font-semibold">
            MP
          </dt>
          <dd>Mannschaftspunkte</dd>
        </div>
        <div class="flex gap-1">
          <dt class="font-semibold">
            BP
          </dt>
          <dd>Brettpunkte</dd>
        </div>
      </dl>
    </template>
  </UCard>
</template>
