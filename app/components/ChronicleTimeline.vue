<script setup lang="ts">
import type { ChronicleMilestone } from '~/utils/chronicleMilestones'

const props = defineProps<{ items: ChronicleMilestone[] }>()
const track = useTemplateRef<HTMLOListElement>('track')
const { trackClass, directions, updateDirections, scroll, revealLink } = useHorizontalTimeline(track, () => props.items)
</script>

<template>
  <section aria-labelledby="chronicle-timeline-heading" class="min-w-0 space-y-5">
    <div class="flex items-center justify-between gap-3">
      <h2 id="chronicle-timeline-heading" class="type-functional text-2xl font-semibold text-highlighted">
        Meilensteine
      </h2>
      <UFieldGroup size="sm">
        <UButton
          aria-controls="chronicle-timeline"
          aria-label="Neuere Stationen"
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-left"
          :disabled="!directions.previous"
          @click="scroll(-1)"
        />
        <UButton
          aria-controls="chronicle-timeline"
          aria-label="Ältere Stationen"
          color="neutral"
          variant="outline"
          icon="i-lucide-chevron-right"
          :disabled="!directions.next"
          @click="scroll(1)"
        />
      </UFieldGroup>
    </div>

    <ol
      id="chronicle-timeline"
      ref="track"
      aria-label="Stationen der Vereinsgeschichte"
      :class="trackClass"
      @scroll.passive="updateDirections"
    >
      <li v-for="(item, index) in items" :key="item.path" class="w-[85%] min-w-0 shrink-0 snap-start sm:w-1/2 lg:w-1/4">
        <div class="relative flex h-2.5 items-center ps-3" aria-hidden="true">
          <span class="absolute inset-x-0 border-t border-default" />
          <span class="relative size-2.5 rounded-full ring-4 ring-(--ui-bg)" :class="index === 0 ? 'bg-primary' : 'bg-accented'" />
        </div>
        <NuxtLink
          :to="item.path"
          no-prefetch
          class="group me-2 mt-2 block rounded-md p-3 transition-colors hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          @focus="revealLink"
        >
          <time :datetime="String(item.year)" class="text-sm font-medium text-muted tabular-nums">{{ item.year }}</time>
          <h3 class="mt-1 flex items-baseline gap-2 text-base font-semibold text-highlighted">
            <span>{{ item.title }}</span>
            <UIcon name="i-lucide-arrow-right" aria-hidden="true" class="relative top-0.5 size-3.5 shrink-0 text-muted group-hover:text-highlighted" />
          </h3>
          <p class="mt-1 text-sm text-muted">
            {{ item.description }}
          </p>
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>
