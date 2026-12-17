<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { currentLeagueSeason } from '~~/shared/constants/league'
import { scheduleSeason } from '../utils/scheduleList'

definePageMeta({ heroWash: 'overview', key: route => route.path })
const description = 'Termine und Ergebnisse unserer Mannschaften.'
useSeoMeta({ title: 'Spielplan', description, robots: 'noindex, nofollow' })
useSiteOgImage(ref({ title: 'Spielplan', description }), { kind: 'page', eyebrow: 'Spielbetrieb' })
const overviewHero = useTeamOverviewHero()

const { data: teams } = await useAsyncData('schedule-teams', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title').all().then(entries => entries.sort(compareTeamStems)))

const route = useRoute()
const current = currentLeagueSeason()
const season = computed(() => scheduleSeason(route.query.saison, current))
const schedule = shallowRef<LeagueSchedule>()
const status = ref('pending')
const loaded = new Map<string, LeagueSchedule>()

// Load only the requested season. Team, date and calendar changes are local.
onMounted(() => watch(season, async (value, _, onCleanup) => {
  schedule.value = loaded.get(value)
  if (schedule.value) {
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
      retry: 0,
    })
    if (!controller.signal.aborted) {
      schedule.value = response.schedule
      if (!response.schedule.incomplete) {
        loaded.set(value, response.schedule)
      }
      status.value = 'success'
    }
  }
  catch {
    if (!controller.signal.aborted) {
      status.value = 'error'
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
          <TeamWeekSchedule :teams="teams ?? []" :schedule="schedule" :status="status" :season-name="season" :current="current" />
        </UPageBody>
      </UContainer>
    </div>
  </NuxtLayout>
</template>
