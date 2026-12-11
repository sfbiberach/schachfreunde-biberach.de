<script setup lang="ts">
import type { LeagueTeamSnapshot } from '../../../shared/types/league'
import { isLeagueSnapshotStale } from '#shared/constants/league'

const LEAGUE_REFRESH_DELAYS_MS = [1_000, 2_000, 4_000] as const

definePageMeta({
  heroWash: 'detail',
  key: route => route.path,
})

const { data: page } = await usePageContent({
  collection: 'team',
})
if (!page.value) {
  throw createError({ statusCode: 404, statusMessage: `team ${useRoute().path} not found`, fatal: true })
}
usePageSeo(page)
useSiteOgImage(page, { kind: 'team' })
const route = useRoute()
const archiveSeason = computed(() => {
  const value = route.query.saison
  return typeof value === 'string' && /^20\d{2}-\d{2}$/u.test(value) ? value.replace('-', '/') : undefined
})
const leagueEndpoint = `/api/teams/${page.value.path.split('/').at(-1)}`
const recentTeam = useState<{ snapshot: LeagueTeamSnapshot, expires: number } | null>(`recent:${leagueEndpoint}`, () => null)
const {
  data: league,
  error: leagueError,
  status: leagueStatus,
  refresh: refreshLeague,
} = await useFetch<LeagueTeamSnapshot>(leagueEndpoint, {
  deep: false,
  server: false,
  lazy: true,
  immediate: !archiveSeason.value,
  getCachedData: (_key, _app, { cause }) => {
    const entry = recentTeam.value
    if (cause === 'initial' && entry && entry.expires > Date.now() && !isLeagueSnapshotStale(entry.snapshot)) {
      return entry.snapshot
    }
  },
  onResponse({ response }) {
    const snapshot: LeagueTeamSnapshot | undefined = response._data
    if (response.ok && snapshot && !isLeagueSnapshotStale(snapshot) && (snapshot.players.length || snapshot.matches.length)) {
      recentTeam.value = { snapshot, expires: Date.now() + 30_000 }
    }
  },
})
// This setup is keyed by the team path, so the retained snapshot belongs only to this team.
const displayedLeague = shallowRef(league.value)
watch(league, (response) => {
  if (response) {
    displayedLeague.value = response
  }
})
const leaguePending = computed(() => !displayedLeague.value && (leagueStatus.value === 'idle' || leagueStatus.value === 'pending'))
const showLeagueLoading = useDelayedPending(() => !displayedLeague.value && leagueStatus.value === 'pending', 400)
const leagueRefreshing = ref(false)
let refreshController: AbortController | undefined
let stopLeagueWatcher: (() => void) | undefined

function waitForRefresh(delay: number, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    if (signal.aborted) {
      resolve(false)
      return
    }

    let timer: ReturnType<typeof setTimeout>
    const abort = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      resolve(false)
    }

    timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve(true)
    }, delay)
    signal.addEventListener('abort', abort, { once: true })
  })
}

async function refreshStaleLeague(initialFetchedAt: string, controller: AbortController) {
  leagueRefreshing.value = true

  try {
    for (const delay of LEAGUE_REFRESH_DELAYS_MS) {
      if (!await waitForRefresh(delay, controller.signal)) {
        return
      }

      await refreshLeague({ signal: controller.signal })

      if (controller.signal.aborted || !league.value || league.value.fetchedAt !== initialFetchedAt) {
        return
      }
    }
  }
  finally {
    if (refreshController === controller) {
      leagueRefreshing.value = false
      refreshController = undefined
    }
  }
}

onMounted(() => {
  stopLeagueWatcher = watch(
    [() => league.value?.fetchedAt, archiveSeason],
    ([fetchedAt, selectedArchive]) => {
      refreshController?.abort()
      refreshController = undefined

      if (selectedArchive || !fetchedAt || !league.value || !isLeagueSnapshotStale(league.value)) {
        leagueRefreshing.value = false
        return
      }

      const controller = new AbortController()
      refreshController = controller
      void refreshStaleLeague(fetchedAt, controller)
    },
    { immediate: true },
  )
})

onScopeDispose(() => {
  stopLeagueWatcher?.()
  refreshController?.abort()
})
const currentSeason = computed(() => displayedLeague.value?.season ?? page.value?.league?.season)
const selectedSeason = computed(() => archiveSeason.value ?? currentSeason.value)
const seasonDirectory = useState<string[]>(`league-seasons:${leagueEndpoint}`, () => [])
const seasonDirectoryLoaded = useState<boolean>(`league-seasons-loaded:${leagueEndpoint}`, () => false)
const directoryLoading = ref(false)
const directoryError = ref(false)
const DISCOVER_SEASON = 'discover'
const discoverOpen = ref(false)
const discoverLoading = ref(false)
const discoverError = ref(false)
const unverifiedSeasons = ref<string[]>([])
const proposedSeason = ref<string>()
const archiveLoading = ref(false)
const archiveError = ref<'missing' | 'failed'>()
const archiveData = shallowRef<LeagueTeamSnapshot>()
const archived = new Map<string, LeagueTeamSnapshot>()
let selection: AbortController | undefined

const seasonItems = computed(() => {
  const seasons = [...new Set([currentSeason.value, archiveData.value?.season, ...seasonDirectory.value].filter((value): value is string => !!value))]
  const verified = seasons.sort().reverse().map(season => ({
    value: season,
    label: season === currentSeason.value ? `${season} · Aktuell` : season,
  }))
  return [...verified, { value: DISCOVER_SEASON, label: 'Weitere Spielzeiten prüfen …' }]
})

async function loadSeasonDirectory(open: boolean) {
  if (!open || directoryLoading.value || seasonDirectoryLoaded.value) {
    return
  }
  directoryLoading.value = true
  directoryError.value = false
  try {
    const { seasons } = await $fetch('/api/league/seasons', { query: { team: leagueEndpoint.split('/').at(-1) } })
    seasonDirectory.value = seasons
    seasonDirectoryLoaded.value = true
  }
  catch {
    directoryError.value = true
  }
  finally {
    directoryLoading.value = false
  }
}

async function discoverSeasons() {
  discoverOpen.value = true
  proposedSeason.value = undefined
  unverifiedSeasons.value = []
  discoverError.value = false
  discoverLoading.value = true
  try {
    const { seasons, unverified } = await $fetch('/api/league/seasons', {
      query: { team: leagueEndpoint.split('/').at(-1), discover: 'true' },
    })
    seasonDirectory.value = seasons
    unverifiedSeasons.value = (unverified ?? []).filter(season => season !== currentSeason.value)
  }
  catch {
    discoverError.value = true
  }
  finally {
    discoverLoading.value = false
  }
}

function confirmUnverifiedSeason() {
  const season = proposedSeason.value
  if (season) {
    discoverOpen.value = false
    chooseSeason(season)
  }
}

function chooseSeason(season: string) {
  if (season === DISCOVER_SEASON) {
    void discoverSeasons()
    return
  }
  if (season === selectedSeason.value) {
    return
  }
  void navigateTo({ query: { ...route.query, saison: season === currentSeason.value ? undefined : season.replace('/', '-') } })
}

async function loadHistoricalSeason(season: string | undefined) {
  selection?.abort()
  selection = undefined
  archiveData.value = season ? archived.get(season) : undefined
  archiveError.value = undefined
  archiveLoading.value = false
  if (!season || archiveData.value) {
    return
  }
  const controller = new AbortController()
  selection = controller
  archiveLoading.value = true
  try {
    const response = await $fetch<LeagueTeamSnapshot>(leagueEndpoint, { query: { season }, signal: controller.signal })
    if (!controller.signal.aborted && response.season === season) {
      archiveData.value = response
      archived.set(season, response)
      seasonDirectory.value = [...new Set([...seasonDirectory.value, season])]
    }
  }
  catch (error) {
    if (!controller.signal.aborted) {
      archiveError.value = (error as { statusCode?: number }).statusCode === 404 ? 'missing' : 'failed'
      if (archiveError.value === 'missing') {
        seasonDirectory.value = seasonDirectory.value.filter(item => item !== season)
      }
    }
  }
  finally {
    if (selection === controller) {
      archiveLoading.value = false
      selection = undefined
    }
  }
}

const selectedLeague = computed(() => archiveSeason.value ? archiveData.value : displayedLeague.value)
const showArchiveLoading = useDelayedPending(() => archiveLoading.value, 400)
onMounted(() => watch(archiveSeason, (season, previous) => {
  void loadHistoricalSeason(season)
  if (!season && previous && !displayedLeague.value && leagueStatus.value !== 'pending') {
    void refreshLeague()
  }
}, { immediate: true }))
onScopeDispose(() => selection?.abort())

const copyBody = useTemplateRef<HTMLElement>('copyBody')
</script>

<template>
  <ArticleDetailLayout v-if="page" :page="page" collection="team" :copy-body="copyBody">
    <div ref="copyBody" data-team-detail>
      <ContentRenderer :value="page" />
    </div>

    <section v-if="page.league" class="mt-12 min-h-[38rem] sm:min-h-[33rem]" aria-label="Mannschaftsdaten" :aria-busy="archiveSeason ? archiveLoading : leaguePending || leagueRefreshing">
      <div class="not-prose mb-4 flex flex-wrap items-center justify-between gap-2 sm:justify-end">
        <label id="team-season-label" class="text-sm font-medium text-muted">Saison</label>
        <USelectMenu
          :model-value="selectedSeason"
          :items="seasonItems"
          value-key="value"
          :search-input="seasonItems.length > 8 ? { placeholder: 'Saison suchen …', autofocus: false } : false"
          :loading="directoryLoading"
          icon="i-lucide-calendar-days"
          color="neutral"
          aria-labelledby="team-season-label"
          class="min-w-38"
          @update:model-value="chooseSeason"
          @update:open="loadSeasonDirectory"
        >
          <template #empty>
            {{ directoryLoading ? 'Saisons werden geladen …' : 'Keine passende Saison' }}
          </template>
        </USelectMenu>
        <p v-if="directoryError" class="basis-full text-sm text-muted sm:text-right" role="status">
          Saisonliste derzeit nicht verfügbar. Öffne die Auswahl erneut, um es noch einmal zu versuchen.
        </p>
      </div>
      <UModal
        v-model:open="discoverOpen"
        title="Weitere Spielzeiten prüfen"
        description="Für diese Spielzeiten ist noch kein Spielplan für diese Mannschaft bestätigt."
      >
        <template #body>
          <p v-if="discoverLoading" class="text-sm text-muted" role="status">
            nuLiga-Archiv wird geladen …
          </p>
          <p v-else-if="discoverError" class="text-sm text-muted" role="status">
            Das nuLiga-Archiv ist gerade nicht erreichbar.
          </p>
          <p v-else-if="!unverifiedSeasons.length" class="text-sm text-muted" role="status">
            Keine weiteren Spielzeiten zum Prüfen gefunden.
          </p>
          <USelectMenu
            v-else
            v-model="proposedSeason"
            :items="unverifiedSeasons"
            :search-input="unverifiedSeasons.length > 8 ? { placeholder: 'Saison suchen …', autofocus: false } : false"
            placeholder="Saison wählen"
            aria-label="Zu prüfende Saison"
            class="w-full"
          />
        </template>
        <template #footer>
          <UButton label="Schließen" color="neutral" variant="ghost" @click="discoverOpen = false" />
          <UButton v-if="unverifiedSeasons.length" label="Saison prüfen" :disabled="!proposedSeason" @click="confirmUnverifiedSeason" />
        </template>
      </UModal>
      <TeamCompetition v-if="selectedLeague" :team="selectedLeague" :refreshing="!archiveSeason && leagueRefreshing" />
      <UAlert
        v-else-if="archiveError"
        class="not-prose"
        color="neutral"
        variant="subtle"
        :title="archiveError === 'missing' ? 'Keine Mannschaftsdaten für diese Saison' : 'Saison derzeit nicht verfügbar'"
        :description="archiveError === 'missing' ? 'Für diese Mannschaft ließ sich in nuLiga kein eindeutiger Eintrag finden.' : 'Die Saison konnte gerade nicht aus nuLiga geladen werden.'"
        :actions="[archiveError === 'missing' ? {
          label: 'Zur aktuellen Saison',
          onClick: () => currentSeason && chooseSeason(currentSeason),
          color: 'neutral',
          variant: 'outline',
        } : {
          label: 'Erneut versuchen',
          onClick: () => loadHistoricalSeason(archiveSeason),
          color: 'neutral',
          variant: 'outline',
        }]"
      />
      <p v-else-if="archiveSeason && showArchiveLoading" class="not-prose text-sm text-muted" role="status">
        Saison {{ archiveSeason }} wird geladen …
      </p>
      <UAlert
        v-else-if="!archiveSeason && leagueError"
        class="not-prose"
        color="warning"
        variant="subtle"
        icon="i-ph-warning-circle-duotone"
        title="Mannschaftsdaten derzeit nicht verfügbar"
        description="Die aktuellen Daten konnten nicht von nuLiga geladen werden. Bitte versuche es später erneut oder öffne die Quelle direkt."
        :actions="[{
          label: 'Bei nuLiga öffnen',
          to: page.league.groupUrl,
          target: '_blank',
          color: 'neutral',
          variant: 'outline',
        }]"
      />
      <p v-else-if="!archiveSeason && showLeagueLoading" class="not-prose text-sm text-muted">
        Mannschaftsdaten werden geladen …
      </p>
    </section>
  </ArticleDetailLayout>
</template>

<style scoped>
/* Match the route scroll to the new team page as soon as its DOM is present. */
:global(html:has([data-team-detail])) {
  scroll-behavior: auto;
}
</style>
