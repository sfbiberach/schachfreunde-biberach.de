<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'

definePageMeta({ heroWash: 'overview', key: route => route.path })
const description = 'Termine und Ergebnisse unserer Mannschaften nach Spielwoche.'
useSeoMeta({ title: 'Spielplan', description, robots: 'noindex, nofollow' })
const overviewHero = useTeamOverviewHero()

const { data: teams } = await useAsyncData('schedule-teams', () =>
  queryCollection('team').where('published', '=', true).select('stem', 'path', 'title').all().then(entries => entries.sort(compareTeamStems)))

const { data: schedule, status, execute } = await useFetch('/api/league/positions', {
  server: false,
  immediate: false,
  retry: 0,
  query: { fixtures: '1' },
  transform: response => (response as { schedule: LeagueSchedule }).schedule,
})
onMounted(() => execute())
</script>

<template>
  <NuxtLayout>
    <UPageHero
      title="Spielplan"
      :description="description"
      :ui="overviewHero"
    />
    <UContainer>
      <USeparator />
      <UPageBody>
        <TeamWeekSchedule :teams="teams ?? []" :schedule="schedule" :status="status" />
      </UPageBody>
    </UContainer>
  </NuxtLayout>
</template>
