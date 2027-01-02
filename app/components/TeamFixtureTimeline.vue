<script setup lang="ts">
import type { WeekFixture } from '~~/shared/types/clubPulse'
import { scheduleRows } from '../utils/scheduleList'

const props = defineProps<{ games: WeekFixture[], season?: string, pending: boolean, notice?: string }>()
const emit = defineEmits<{ retry: [] }>()
const showLoading = useDelayedPending(() => props.pending && !props.games.length)
const rows = computed(() => props.season
  ? scheduleRows(props.games, props.season).map(game => ({
      ...game,
      points: splitLeagueScore(game.result),
      side: ownScoreSide(game, game.own),
      outcome: leagueOutcomeBadge(game, game.own),
    }))
  : [])
const nextIndex = computed(() => rows.value.findIndex(game => !game.result))
const track = useTemplateRef<HTMLOListElement>('track')
const { trackClass, directions, updateDirections, scroll, revealLink } = useHorizontalTimeline(track, rows)

// End the opening view with the next fixture (or the last result).
// The HTML already contains the full strip. Position it before hydration,
// while keeping earlier results accessible by swipe, keyboard and buttons.
const openingEnd = computed(() => nextIndex.value < 0 ? rows.value.length : nextIndex.value + 1)
onPrehydrate((section) => {
  const list = section.querySelector<HTMLOListElement>('#team-fixtures')
  const width = list?.firstElementChild?.clientWidth
  if (list && width) {
    const slots = Math.round(list.clientWidth / width)
    list.scrollLeft = Math.max(0, Number(list.dataset.openingEnd) - slots) * width
    list.dataset.positioned = 'true'
  }
})

// A client navigation or an empty server cache creates the strip later.
// Never reset a strip the visitor could already have swiped.
watch(track, (list) => {
  const width = list?.firstElementChild?.clientWidth
  if (list && width && !list.dataset.positioned) {
    const slots = Math.round(list.clientWidth / width)
    list.scrollLeft = Math.max(0, openingEnd.value - slots) * width
    list.dataset.positioned = 'true'
    updateDirections()
  }
}, { flush: 'post' })
</script>

<template>
  <section aria-labelledby="team-fixtures-title" class="min-w-0 space-y-5">
    <div class="flex items-center justify-between gap-3">
      <h2 id="team-fixtures-title" class="type-functional text-2xl font-semibold text-highlighted">
        <ULink to="/spielplan" :prefetch="false" class="group flex items-center gap-2 text-highlighted hover:text-primary">
          Spielplan <UIcon name="i-lucide-arrow-right" class="size-5 text-muted group-hover:text-primary" aria-hidden="true" />
        </ULink>
      </h2>
      <UFieldGroup v-show="directions.previous || directions.next" size="sm" role="group" aria-label="Begegnungen durchblättern">
        <UButton
          v-for="direction in ([-1, 1] as const)"
          :key="direction"
          :aria-label="direction < 0 ? 'Frühere Begegnungen' : 'Spätere Begegnungen'"
          aria-controls="team-fixtures"
          :icon="direction < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'"
          color="neutral"
          variant="ghost"
          square
          :disabled="direction < 0 ? !directions.previous : !directions.next"
          @click="scroll(direction)"
        />
      </UFieldGroup>
    </div>
    <ol v-if="rows.length" id="team-fixtures" ref="track" :data-opening-end="openingEnd" :class="trackClass" class="relative type-functional" @scroll.passive="updateDirections">
      <li v-for="(game, index) in rows" :key="game.id" class="flex w-[85%] min-w-0 shrink-0 snap-start flex-col sm:w-1/2 lg:w-1/3 xl:w-1/4">
        <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
          <span class="absolute inset-x-0 border-t border-default" />
          <span class="relative size-2.5 rounded-full ring-4 ring-(--ui-bg)" :class="index === nextIndex ? 'bg-primary' : 'bg-accented'" />
        </div>
        <ULink
          :to="game.teamPath"
          :prefetch="false"
          class="me-3 mt-3 grid flex-1 grid-cols-[1fr_auto] content-start items-center gap-x-2 gap-y-1 rounded-lg p-3 text-sm text-toned sm:mt-2 hover:bg-elevated/60 focus-visible:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          @focus="revealLink"
        >
          <time :datetime="game.date" class="col-span-2" :class="index === nextIndex ? 'text-primary-700 dark:text-primary-300' : 'text-muted'">
            <span v-if="index === nextIndex" class="sr-only">Nächstes Spiel · </span>
            <span class="sm:hidden">{{ leagueFixtureLabel({ date: game.date }) }}</span>
            <span class="hidden sm:inline">{{ formatLeagueDate(game.date) }}</span>
          </time>
          <span class="min-w-0 leading-6">
            <span v-for="side in (['home', 'away'] as const)" :key="side" class="block wrap-anywhere" :class="{ 'font-semibold text-highlighted': game[side] === game.own }">
              <span class="sr-only">{{ side === 'home' ? 'Heim' : 'Gast' }}</span>
              {{ side === 'home' ? game.homeLabel : game.awayLabel }}
            </span>
          </span>
          <span class="min-w-16 max-w-24 text-end leading-5 font-semibold wrap-anywhere text-highlighted tabular-nums">
            <template v-if="game.points">
              <span class="sr-only">Ergebnis </span>
              <span :class="{ 'font-normal text-toned': game.side === 'away' }">{{ game.points.home }}</span><span class="mx-0.5 text-muted">:</span><span :class="{ 'font-normal text-toned': game.side === 'home' }">{{ game.points.away }}</span>
              <span v-if="game.outcome" class="mt-0.5 block text-xs font-medium" :class="game.outcome.class">{{ game.outcome.label }}</span>
            </template>
            <template v-else-if="game.result">{{ game.result }}</template>
            <span v-else-if="game.time && game.time !== '00:00'" class="flex items-center justify-end gap-1 font-medium text-toned">
              <UIcon name="i-lucide-clock" aria-hidden="true" class="size-3.5 text-muted" />
              {{ game.time }}<span class="sr-only"> Uhr</span>
            </span>
            <template v-else><span class="sr-only">Uhrzeit offen</span><span aria-hidden="true">–</span></template>
          </span>
        </ULink>
      </li>
    </ol>
    <div v-else-if="!notice" class="flex min-h-[7.375rem] items-center gap-4 overflow-hidden sm:min-h-[7.125rem]" :aria-busy="pending">
      <template v-if="showLoading">
        <USkeleton v-for="n in 4" :key="n" class="h-20 w-[85%] shrink-0 sm:flex-1" :class="{ 'hidden lg:block': n === 3, 'hidden xl:block': n === 4 }" />
      </template>
      <p v-else-if="!pending && !notice" class="text-sm text-muted">
        Für diese Saison sind keine Begegnungen hinterlegt.
      </p>
    </div>
    <div v-if="notice" class="flex flex-wrap items-center gap-x-3 text-sm text-muted">
      <p role="status">
        {{ notice }}
      </p>
      <UButton variant="link" class="px-0" :disabled="pending" @click="emit('retry')">
        Erneut versuchen
      </UButton>
    </div>
  </section>
</template>

<style scoped>
/* A streamed document can paint before Nuxt's inline positioning script.
   Keep the measured space reserved until that script has set the offset. */
@media (scripting: enabled) and (width < 80rem) {
  #team-fixtures:not([data-positioned]):not([data-opening-end="1"]) {
    visibility: hidden;
  }
}
</style>
