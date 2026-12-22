<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { currentLeagueSeason } from '~~/shared/constants/league'
import { scheduleSeason } from '../utils/scheduleList'

definePageMeta({ heroWash: 'overview', key: route => route.path })
const description = 'Termine und Ergebnisse unserer Mannschaften.'
useSeoMeta({ title: 'Spielplan', description })
useSiteOgImage(ref({ title: 'Spielplan', description }), { kind: 'page', eyebrow: 'Mannschaften' })
const overviewHero = useTeamOverviewHero()

// The prerendered HTML is shared by every season. Check the actual URL before
// preloading, so an archive link only requests the chosen season.
onPrehydrate(() => {
  if (!new URLSearchParams(location.search).has('saison')) {
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'fetch'
    link.crossOrigin = 'anonymous'
    link.href = '/api/league/positions?fixtures=1'
    document.head.append(link)
  }
})

const { data: teams, error: teamError } = await useAsyncData('schedule-teams', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title').all().then(entries => entries.sort(compareTeamStems)))

checkPageLoad(teamError.value)
const route = useRoute()
const current = currentLeagueSeason()
const season = computed(() => scheduleSeason(route.query.saison, current))
const schedule = shallowRef<LeagueSchedule>()
const status = ref('pending')
const attempt = ref(0)
const archives = new Map<string, LeagueSchedule>()

// Load only the requested season. Team, date and calendar changes are local.
onMounted(() => watch([season, attempt], async ([value], previous, onCleanup) => {
  // Keep the last valid rows only during a retry of this exact season.
  if (previous[0] !== value) {
    schedule.value = archives.get(value)
  }
  if (archives.has(value)) {
    status.value = 'success'
    return
  }
  status.value = 'pending'
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    const response = await $fetch<{ schedule: LeagueSchedule }>('/api/league/positions', {
      query: { fixtures: '1', season: value === current ? undefined : value },
      signal: controller.signal,
      timeout: 20_000,
      retry: 0,
    })
    if (!controller.signal.aborted) {
      if (!Array.isArray(response?.schedule?.weeks)) {
        throw new Error('Invalid schedule')
      }
      schedule.value = response.schedule
      if (value !== current && !response.schedule.incomplete) {
        archives.set(value, response.schedule)
      }
      status.value = 'success'
    }
  }
  catch (error) {
    if (!controller.signal.aborted) {
      const code = (error as { statusCode?: number }).statusCode
      status.value = value !== current && (code === 404 || code === 400) ? 'missing' : 'error'
    }
  }
}, { immediate: true }))
</script>

<template>
  <NuxtLayout>
    <UPageHero
      title="Spielplan"
      :description="description"
      :ui="{ ...overviewHero, container: 'max-md:py-5' }"
      class="bg-linear-to-b from-transparent from-50% to-default"
    />
    <div class="relative flow-root bg-default">
      <UContainer>
        <UPageBody class="max-md:mt-4">
          <TeamWeekSchedule :teams="teams ?? []" :schedule="schedule" :status="status" :season-name="season" :current="current" @retry="attempt++" />
        </UPageBody>
      </UContainer>
    </div>
  </NuxtLayout>
</template>
