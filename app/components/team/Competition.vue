<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'
import type { LeagueTeamSnapshot } from '../../../shared/types/league'
import { berlinLeagueTime, leaguePosition } from '#shared/constants/league'
import { reviewedScheduleTotal } from '#shared/utils/reviewedSchedule'
import { seasonSummary } from '#shared/utils/seasonSummary'
import { resolveFixture } from '../../utils/scheduleList'

const props = defineProps<{
  team: LeagueTeamSnapshot & { groupUrl: string }
  refreshing?: boolean
  stale?: boolean
  targetMatch?: string
}>()

const showRefresh = useDelayedPending(() => !!props.refreshing)
const selectedId = computed(() => {
  if (!props.targetMatch) {
    return
  }
  const { team } = props
  const singleRound = team.completeSchedule || reviewedScheduleTotal(team)
  return resolveFixture(team.matches, props.targetMatch, singleRound ? team.season : undefined)
})

// This component mounts with the selected season's data, including slow archive loads.
// Only a navigation moves focus, never a background result refresh.
onMounted(() => watch(() => props.targetMatch, (target, _, onCleanup) => {
  if (!target) {
    return
  }
  const frame = requestAnimationFrame(() => {
    const el = document.getElementById('selected-fixture') ?? document.getElementById('matches-heading')
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'start', behavior: 'instant' })
  })
  onCleanup(() => cancelAnimationFrame(frame))
}, { immediate: true, flush: 'post' }))

const activeTab = defineModel<string | number>({ required: true })
const position = computed(() => leaguePosition(props.team))
const progress = computed(() => seasonSummary(props.team, berlinLeagueTime(Date.now()).date))
const matches = computed(() => props.team.matches.toSorted((left, right) =>
  left.date.localeCompare(right.date)
  || (left.time ?? '24:00').localeCompare(right.time ?? '24:00')
  || (left.round ?? '').localeCompare(right.round ?? '', 'de', { numeric: true })
  || left.id.localeCompare(right.id),
))

const tabItems: TabsItem[] = [
  {
    label: 'Spiele',
    icon: 'i-ph-calendar-duotone',
    value: 'matches',
    slot: 'matches',
  },
  {
    label: 'Aufstellung',
    icon: 'i-ph-users-three-duotone',
    value: 'lineup',
    slot: 'lineup',
  },
  {
    label: 'Tabelle',
    icon: 'i-ph-ranking-duotone',
    value: 'standings',
    slot: 'standings',
  },
]
</script>

<template>
  <div class="not-prose space-y-8">
    <UCard variant="subtle" :ui="{ body: 'p-0 sm:p-0', footer: 'py-3 sm:py-3' }">
      <dl class="competition-summary relative isolate grid grid-cols-2 sm:grid-cols-3">
        <div class="col-span-2 space-y-1 p-4 sm:col-span-1 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-trophy-duotone" class="size-4 shrink-0 text-primary" />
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
            <UIcon name="i-ph-users-three-duotone" class="size-4 shrink-0 text-primary" />
            {{ team.lineupRestricted ? 'Aufstellung' : 'Spieler' }}
          </dt>
          <dd class="font-semibold text-highlighted">
            {{ team.lineupRestricted ? 'Bei nuLiga mit Anmeldung' : team.players.length || 'Keine Angabe' }}
          </dd>
        </div>
        <div class="space-y-1 border-t border-l border-default p-4 sm:border-t-0 sm:p-5">
          <dt class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-ph-calendar-check-duotone" class="size-4 shrink-0 text-primary" />
            Spielplan
          </dt>
          <dd class="font-semibold text-highlighted max-[22.5rem]:text-sm">
            {{ progress ? formatLeagueProgress(progress) : 'Keine Angabe' }}
          </dd>
        </div>
      </dl>

      <template #footer>
        <div class="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span role="status" aria-live="polite">
            <span v-if="stale">Gespeicherte Daten können veraltet sein. </span>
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
          <UIcon v-if="showRefresh" name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin" aria-hidden="true" />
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
        content: 'min-w-0 pt-8',
      }"
    >
      <template #matches>
        <section aria-labelledby="matches-heading">
          <div class="mb-6">
            <h2 id="matches-heading" tabindex="-1" class="scroll-mt-24 text-2xl font-bold text-highlighted">
              Spielplan
            </h2>
          </div>

          <p v-if="targetMatch && !selectedId && matches.length" class="mb-3 text-sm text-muted" role="status">
            Die verlinkte Begegnung wurde in dieser Saison nicht gefunden.
          </p>
          <TeamMatchTable v-if="matches.length" :matches="matches" :season="team.season" :team-name="team.team.name" :selected-id="selectedId" :targeted="!!targetMatch" />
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

<style scoped>
.competition-summary {
  background: radial-gradient(
    ellipse 100% 150px at 100% -12px,
    color-mix(in srgb, var(--ui-primary) 11%, transparent),
    color-mix(in srgb, var(--ui-primary) 5%, transparent) 43%,
    transparent
  ) top right / min(86%, 520px) 100% no-repeat;
}

/* Fade the squares before the wider blue glow reaches the text. */
.competition-summary::before {
  --tile-pair: clamp(84px, 11vw, 132px);
  content: '';
  position: absolute;
  inset: 0 0 0 auto;
  z-index: -1;
  width: min(48%, 305px);
  pointer-events: none;
  background: repeating-conic-gradient(
    color-mix(in srgb, var(--ui-primary) 9%, transparent) 0% 25%,
    transparent 25% 50%
  ) top right / var(--tile-pair) var(--tile-pair);
  mask-image: radial-gradient(ellipse 100% 113px at top right, black 4%, #000b 33%, #0003 63%, transparent 97%);
}
</style>
