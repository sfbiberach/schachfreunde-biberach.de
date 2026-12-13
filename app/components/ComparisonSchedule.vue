<script setup lang="ts">
import type { LeagueSchedule } from '~~/shared/types/clubPulse'
import { useNow } from '@vueuse/core'
import { comparisonRange } from '../utils/comparison'

const props = defineProps<{ schedule?: LeagueSchedule, status: string }>()
const weeks = computed(() => props.schedule?.weeks ?? [])
const index = ref(0)
watch(() => props.schedule, (schedule) => {
  index.value = Math.max(0, weeks.value.findIndex(week => week.from === schedule?.start))
}, { immediate: true })
const week = computed(() => weeks.value[index.value])
const now = useNow({ interval: 60_000 })
</script>

<template>
  <section class="space-y-3" aria-labelledby="schedule-title">
    <div class="flex items-center gap-3">
      <h2 id="schedule-title" class="type-functional text-2xl font-semibold text-highlighted">
        Spielplan
      </h2>
      <UBadge variant="subtle" color="neutral">
        Variante B
      </UBadge>
    </div>
    <template v-if="week">
      <div class="flex items-center justify-between gap-2">
        <p aria-live="polite" class="text-sm font-medium">
          {{ comparisonRange(week) }}
        </p>
        <div class="flex gap-1">
          <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-left" aria-label="Vorherige Woche" :disabled="!index" @click="index--" />
          <UButton color="neutral" variant="ghost" icon="i-lucide-chevron-right" aria-label="Nächste Woche" :disabled="index >= weeks.length - 1" @click="index++" />
        </div>
      </div>
      <ComparisonFixtures v-if="week.fixtures?.length" :games="week.fixtures" :now="now.getTime()" />
      <UEmpty v-else variant="subtle" :title="week.partial ? 'Keine Begegnungen bekannt' : 'Keine Spiele in dieser Woche'" />
      <p v-if="week.partial" class="text-sm text-muted">
        Daten für einzelne Teams fehlen.
      </p>
    </template>
    <p v-else role="status" class="text-muted">
      {{ status === 'error' ? 'Spielplan derzeit nicht verfügbar.' : 'Spielplan wird geladen …' }}
    </p>
  </section>
</template>
