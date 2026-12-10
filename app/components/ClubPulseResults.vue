<script setup lang="ts">
import type { ClubPulseResultWindow } from '~~/shared/types/clubPulse'

const props = defineProps<{
  window?: ClubPulseResultWindow
  layout: 'mobile' | 'desktop'
  partial?: boolean
}>()

const formatter = new Intl.DateTimeFormat('de-DE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const resultWindowLabel = computed(() => {
  const window = props.window
  return window && formatter.formatRange(new Date(`${window.from}T12:00:00Z`), new Date(`${window.to}T12:00:00Z`))
})
const expanded = ref(false)
const previewSize = computed(() => props.layout === 'desktop' ? 4 : 2)
const results = computed(() => props.window?.matches ?? [])
const visibleResults = computed(() => expanded.value ? results.value : results.value.slice(0, previewSize.value))
const hasMore = computed(() => results.value.length > previewSize.value)

watch(() => props.window?.from, () => {
  expanded.value = false
})

function displayTeam(name: string) {
  const displayName = props.layout === 'mobile' && !expanded.value
    ? name.replace(/^SF HN-Biberach(?=\s|$)/u, 'Biberach')
    : name
  return displayName.replace(/ (?=\d+$)/u, '\u00A0')
}

function normalizeMatchScore(result?: string) {
  return result?.replace(/([,.]0)(?=\s*:|\s*$)/gu, '')
}
</script>

<template>
  <section
    v-if="results.length"
    :id="`${layout}-match-results`"
    :aria-labelledby="`${layout}-match-results-title`"
  >
    <header class="mb-1 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <h2 :id="`${layout}-match-results-title`" class="type-section text-lg leading-6 font-semibold text-highlighted">
          Spielergebnisse
        </h2>
        <p class="type-functional text-xs text-muted">
          {{ resultWindowLabel }}
        </p>
      </div>
      <UButton
        v-if="hasMore"
        type="button"
        color="neutral"
        variant="ghost"
        size="sm"
        :trailing-icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :aria-expanded="expanded"
        :aria-controls="`${layout}-match-results-list`"
        class="min-h-11 shrink-0"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Weniger' : `Alle ${results.length}` }}
      </UButton>
    </header>
    <ul
      :id="`${layout}-match-results-list`" class="type-functional grid gap-y-0.5"
      :class="layout === 'desktop' ? '@[27rem]/club-pulse:grid-cols-2 @[27rem]/club-pulse:gap-x-5' : 'sm:grid-cols-2 sm:gap-x-6'"
    >
      <li v-for="{ match, team } in visibleResults" :key="`${team.season}/${match.id}`" class="min-w-0">
        <ULink
          :to="team.path"
          :prefetch="false"
          :aria-label="`${match.home} ${normalizeMatchScore(match.result)} ${match.away}`"
          class="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md px-1 py-1 text-[13px] leading-5 no-underline lg:text-xs hover:bg-elevated/50 hover:no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <span
            class="min-w-0"
            :class="[
              (expanded || layout === 'desktop') ? 'wrap-anywhere' : 'truncate',
              match.home === team.name ? 'font-semibold text-highlighted' : 'text-toned',
            ]"
          >{{ displayTeam(match.home) }}</span>
          <UBadge color="neutral" variant="subtle" size="sm" class="shrink-0 font-semibold whitespace-nowrap tabular-nums">
            {{ normalizeMatchScore(match.result) }}
          </UBadge>
          <span
            class="min-w-0"
            :class="[
              (expanded || layout === 'desktop') ? 'wrap-anywhere' : 'truncate',
              match.away === team.name ? 'font-semibold text-highlighted' : 'text-toned',
            ]"
          >{{ displayTeam(match.away) }}</span>
        </ULink>
      </li>
    </ul>
    <p v-if="partial" class="mt-2 text-xs text-muted">
      Nicht alle Mannschaftsdaten sind derzeit verfügbar.
    </p>
  </section>
</template>
