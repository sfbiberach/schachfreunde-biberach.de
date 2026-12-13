<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { formatMatchWeek } from '../utils/clubWeek'

const props = defineProps<{ schedule?: LeagueSchedule, status: string }>()
const weeks = computed(() => props.schedule?.weeks ?? [])
// The server selects the opening match week in Berlin, including breaks in play.
const start = computed(() => Math.max(0, weeks.value.findIndex(week => week.from === props.schedule?.start)))
const index = ref(0)
watch(() => props.schedule, () => {
  index.value = start.value
}, { immediate: true })
const week = computed(() => weeks.value[index.value])
</script>

<template>
  <section class="space-y-3 first:mb-6" aria-labelledby="schedule-title">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="schedule-title" class="type-functional text-2xl font-semibold text-highlighted">
        Spielplan
      </h2>
      <div class="flex flex-wrap items-center gap-1">
        <UButton
          color="neutral"
          variant="ghost"
          size="sm"
          label="Aktuelle Woche"
          :aria-disabled="index === start"
          @click="index = start"
        />
        <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-chevron-left" aria-label="Vorherige Woche" :disabled="!index" @click="index--" />
        <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-chevron-right" aria-label="Nächste Woche" :disabled="index >= weeks.length - 1" @click="index++" />
      </div>
    </div>
    <!-- Keep the cards below stable even when the week label wraps at large text sizes. -->
    <div class="@container flex h-40 flex-col gap-3 lg:h-36">
      <p aria-live="polite" class="min-h-5 shrink-0 text-sm font-medium">
        <template v-if="week">
          {{ formatMatchWeek(week) }}
          <span v-if="week.fixtures?.length" class="text-muted">· {{ week.fixtures.length }} {{ week.fixtures.length === 1 ? 'Spiel' : 'Spiele' }}</span>
        </template>
      </p>
      <div :key="week?.from" class="flex-1 overflow-y-auto">
        <template v-if="week">
          <p v-if="week.partial" class="text-sm text-muted">
            Daten für einzelne Teams fehlen.
          </p>
          <UCard v-if="week.fixtures?.length" variant="subtle" class="ring-inset" :class="{ '@4xl:max-w-lg': week.fixtures.length === 1 }" :ui="{ body: 'p-0 sm:p-0' }">
            <LeagueFixtures :games="week.fixtures" overview />
          </UCard>
          <UEmpty v-else variant="subtle" :title="week.partial ? 'Keine Begegnungen bekannt' : 'Keine Spiele in dieser Woche'" />
        </template>
        <p v-else role="status" class="text-muted">
          {{ status === 'error' ? 'Spielplan derzeit nicht verfügbar.' : 'Spielplan wird geladen …' }}
        </p>
      </div>
    </div>
  </section>
</template>
