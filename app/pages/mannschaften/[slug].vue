<script setup lang="ts">
import type { LeagueTeamSnapshot } from '../../../shared/types/league'
import { isLeagueSnapshotStale } from '#shared/constants/league'

type TeamData = LeagueTeamSnapshot & { groupUrl: string }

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
const router = useRouter()
const { tab, teamLink } = useTeamLink()
const activeTab = computed<string | number>({
  get: () => tab.value ?? 'matches',
  set: value => selectTab(value === 'lineup' || value === 'standings' ? value : undefined),
})

function selectTab(value: typeof tab.value) {
  const query = { ...route.query, bereich: undefined, tab: value }
  void navigateTo({ query, hash: route.hash }, { replace: true })
}

onMounted(() => {
  // Nuxt revisits an unchanged hash even on a query-only update.
  const scroll = router.options.scrollBehavior
  const keepAnchor: typeof scroll = (to, from, saved) =>
    !saved && to.path === from.path && to.hash && to.hash === from.hash
    && (to.query.tab !== from.query.tab || to.query.saison !== from.query.saison)
      ? false
      : scroll?.(to, from, saved)
  router.options.scrollBehavior = keepAnchor
  onBeforeUnmount(() => {
    if (router.options.scrollBehavior === keepAnchor) {
      router.options.scrollBehavior = scroll
    }
  })

  if (route.query.bereich !== undefined || route.query.tab !== tab.value) {
    selectTab(tab.value)
  }
})

const archiveSeason = computed(() => {
  const value = route.query.saison
  return typeof value === 'string' && /^20\d{2}-\d{2}$/u.test(value) ? value.replace('-', '/') : undefined
})
const leagueEndpoint = `/api/teams/${page.value.path.split('/').at(-1)}`
const recentTeam = useState<{ snapshot: TeamData, expires: number } | null>(`recent:${leagueEndpoint}`, () => null)
const {
  data: league,
  error: leagueError,
  status: leagueStatus,
  refresh: refreshLeague,
} = await useFetch<TeamData>(leagueEndpoint, {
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
    const snapshot: TeamData | undefined = response._data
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
const seasonDirectoryExpires = useState<number>(`league-seasons-expires:${leagueEndpoint}`, () => 0)
const directoryPartial = useState<boolean>(`league-seasons-partial:${leagueEndpoint}`, () => false)
const directoryLoading = ref(false)
const directoryError = ref(false)
const archiveLoading = ref(false)
const archiveError = ref<'missing' | 'failed'>()
const archiveData = shallowRef<TeamData>()
const archived = new Map<string, TeamData>()
let selection: AbortController | undefined

const seasonItems = computed(() => {
  const seasons = [...new Set([currentSeason.value, archiveData.value?.season, ...seasonDirectory.value].filter((value): value is string => !!value))]
  return seasons.sort().reverse().map(season => ({
    value: season,
    label: season,
  }))
})

async function loadSeasonDirectory() {
  if (directoryLoading.value || seasonDirectoryExpires.value > Date.now()) {
    return
  }
  directoryLoading.value = true
  directoryError.value = false
  try {
    const { seasons, partial } = await $fetch('/api/league/seasons', { query: { team: leagueEndpoint.split('/').at(-1) } })
    seasonDirectory.value = seasons
    directoryPartial.value = partial
    seasonDirectoryExpires.value = Date.now() + (partial ? 5 : 30) * 60_000
  }
  catch {
    directoryError.value = true
  }
  finally {
    directoryLoading.value = false
  }
}

function chooseSeason(season: string) {
  if (season === selectedSeason.value) {
    return
  }
  void navigateTo({ hash: route.hash, query: { ...route.query, saison: season === currentSeason.value ? undefined : season.replace('/', '-') } })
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
    const response = await $fetch<TeamData>(leagueEndpoint, { query: { season }, signal: controller.signal })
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
const detailPage = computed(() => {
  const team = page.value
  const league = team?.league
  if (!league || !team?.links?.length) {
    return team
  }
  const snapshot = selectedLeague.value
  const links = team.links.map((link) => {
    if (link.to !== league.groupUrl) {
      return link
    }
    if (snapshot?.groupUrl && snapshot.season === selectedSeason.value) {
      return { ...link, to: snapshot.groupUrl }
    }
    return archiveSeason.value ? { ...link, label: `Liga ${league.season} bei nuLiga` } : link
  })
  return { ...team, links }
})
const showArchiveLoading = useDelayedPending(() => archiveLoading.value, 400)
onMounted(() => watch(archiveSeason, (season, previous) => {
  void loadHistoricalSeason(season)
  if (!season && previous && !displayedLeague.value && leagueStatus.value !== 'pending') {
    void refreshLeague()
  }
}, { immediate: true }))
onScopeDispose(() => selection?.abort())
onMounted(() => {
  void loadSeasonDirectory()
})

const site = useSiteConfig()
const copyUrl = computed(() => {
  const url = new URL(teamLink(route.path), site.url)
  if (archiveSeason.value) {
    url.searchParams.set('saison', archiveSeason.value.replace('/', '-'))
  }
  url.hash = route.hash
  return url.href
})
const { config } = useVariant('team')
const breadcrumbs = computed(() => config.value.breadcrumbs?.map(item => ({
  ...item,
  to: item.to === '/mannschaften' ? teamLink(item.to) : item.to,
})))
const copyBody = useTemplateRef<HTMLElement>('copyBody')
</script>

<template>
  <ArticleDetailLayout
    v-if="page && detailPage"
    :page="detailPage"
    collection="team"
    :copy-body="copyBody"
    :copy-url="copyUrl"
    :breadcrumbs="breadcrumbs"
  >
    <div ref="copyBody" data-team-detail>
      <ContentRenderer :value="page" />
    </div>

    <section
      v-if="page.league"
      class="min-h-[38rem] sm:min-h-[33rem]"
      :class="{ 'mt-12': page.body?.value?.length }"
      aria-label="Mannschaftsdaten"
      :aria-busy="archiveSeason ? archiveLoading : leaguePending || leagueRefreshing"
    >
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
          size="sm"
          aria-labelledby="team-season-label"
          @update:model-value="chooseSeason"
          @update:open="open => open && loadSeasonDirectory()"
        >
          <template #empty>
            {{ directoryLoading ? 'Saisons werden geladen …' : 'Keine passende Saison' }}
          </template>
        </USelectMenu>
        <p v-if="directoryError || directoryPartial" class="basis-full text-sm text-muted sm:text-right" role="status">
          {{ directoryError ? 'Saisonliste derzeit nicht verfügbar.' : 'Saisonliste derzeit unvollständig.' }}
        </p>
      </div>
      <TeamCompetition v-if="selectedLeague" v-model="activeTab" :team="selectedLeague" :refreshing="!archiveSeason && leagueRefreshing" />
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
