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
  getCachedData: (_key, _app, { cause }) => {
    const entry = recentTeam.value
    if (cause === 'initial' && entry && entry.expires > Date.now() && !isLeagueSnapshotStale(entry.snapshot.fetchedAt)) {
      return entry.snapshot
    }
  },
  onResponse({ response }) {
    const snapshot: LeagueTeamSnapshot | undefined = response._data
    if (response.ok && snapshot && !isLeagueSnapshotStale(snapshot.fetchedAt) && (snapshot.players.length || snapshot.matches.length)) {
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
    () => league.value?.fetchedAt,
    (fetchedAt) => {
      refreshController?.abort()
      refreshController = undefined

      if (!fetchedAt || !isLeagueSnapshotStale(fetchedAt)) {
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
const copyBody = useTemplateRef<HTMLElement>('copyBody')
</script>

<template>
  <ArticleDetailLayout v-if="page" :page="page" collection="team" :copy-body="copyBody">
    <div ref="copyBody" data-team-detail>
      <ContentRenderer :value="page" />
    </div>

    <section v-if="page.league" class="mt-12 min-h-[38rem] sm:min-h-[33rem]" aria-label="Mannschaftsdaten" :aria-busy="leaguePending || leagueRefreshing">
      <TeamCompetition v-if="displayedLeague" :team="displayedLeague" :refreshing="leagueRefreshing" />
      <UAlert
        v-else-if="leagueError"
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
      <p v-else-if="showLeagueLoading" class="not-prose text-sm text-muted">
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
