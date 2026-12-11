<script setup lang="ts">
import type { LeaguePlayer } from '../../../shared/types/league'

const props = defineProps<{ players: LeaguePlayer[] }>()

const groups = computed(() => [
  { label: 'Stammspieler', players: props.players.filter(player => player.role === 'starter') },
  { label: 'Ersatzspieler', players: props.players.filter(player => player.role === 'reserve') },
].filter(group => group.players.length))
</script>

<template>
  <UCard v-if="groups.length" variant="subtle" :ui="{ body: 'p-0 sm:p-0' }">
    <table class="w-full table-fixed text-left text-sm">
      <caption class="sr-only">
        Gemeldete Mannschaftsaufstellung
      </caption>
      <thead class="border-b border-accented text-highlighted">
        <tr>
          <th scope="col" class="w-13 px-2 py-3 font-semibold sm:w-20 sm:px-4">
            Brett
          </th>
          <th scope="col" class="px-2 py-3 font-semibold sm:px-4">
            Spieler
          </th>
          <th scope="col" class="w-15 px-2 py-3 text-right font-semibold sm:w-20 sm:px-4">
            DWZ
          </th>
          <th scope="col" class="hidden w-24 px-4 py-3 text-right font-semibold sm:table-cell">
            Einsätze
          </th>
          <th scope="col" class="hidden w-33 px-4 py-3 text-right font-semibold whitespace-nowrap sm:table-cell">
            Brettpunkte
          </th>
        </tr>
      </thead>
      <tbody v-for="group in groups" :key="group.label">
        <tr class="border-y border-default bg-elevated/50">
          <th scope="rowgroup" colspan="3" class="px-2 py-2 text-xs font-medium text-muted sm:hidden">
            {{ group.label }}
          </th>
          <th scope="rowgroup" colspan="5" class="hidden px-4 py-2 text-xs font-medium text-muted sm:table-cell">
            {{ group.label }}
          </th>
        </tr>
        <tr v-for="player in group.players" :key="player.board" class="border-b border-default last:border-b-0">
          <td class="px-2 py-3 tabular-nums sm:px-4">
            {{ player.board }}
          </td>
          <th scope="row" class="wrap-break-word px-2 py-3 font-medium text-highlighted sm:px-4">
            {{ player.name }}
          </th>
          <td class="px-2 py-3 text-right tabular-nums sm:px-4">
            {{ player.rating ?? '–' }}
          </td>
          <td class="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
            {{ player.appearances ?? '–' }}
          </td>
          <td class="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
            {{ player.boardPoints ?? '–' }}
          </td>
        </tr>
      </tbody>
    </table>
  </UCard>
  <UEmpty v-else icon="i-ph-users-three-duotone" title="Keine Aufstellung verfügbar" />
</template>
