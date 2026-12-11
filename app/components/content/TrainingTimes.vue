<script setup lang="ts">
defineProps<{
  layout?: 'compact' | 'rows'
}>()

const { data } = await useAsyncData('landing-training-times', () =>
  queryCollection('landing').path('/').select('training').first())

const weekday = computed(() => {
  const training = data.value?.training
  // 4 January 1970 was a Sunday, the same zero index used by the schedule.
  return training
    ? new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' }).format(Date.UTC(1970, 0, 4 + training.weekday))
    : undefined
})
</script>

<template>
  <template v-if="data?.training && weekday">
    <div v-if="layout === 'compact'">
      <h3 class="mb-2 text-xl font-semibold text-highlighted">
        Training am {{ weekday }}
      </h3>
      <p class="flex flex-wrap gap-x-3 gap-y-1">
        <span class="whitespace-nowrap">
          Jugend <span class="font-medium text-highlighted tabular-nums">{{ data.training.youthTime }} Uhr</span>
        </span>
        <span aria-hidden="true" class="hidden min-[420px]:inline">·</span>
        <span class="whitespace-nowrap">
          Erwachsene <span class="font-medium text-highlighted tabular-nums">{{ data.training.adultTime }} Uhr</span>
        </span>
      </p>
      <p class="mt-1">
        Keine Voranmeldung nötig.
      </p>
    </div>
    <div v-else-if="layout === 'rows'">
      <p class="mb-2 font-medium text-toned">
        {{ weekday }}
      </p>
      <dl class="grid max-w-64 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
        <dt>Jugend</dt>
        <dd class="text-end font-medium text-highlighted tabular-nums">
          {{ data.training.youthTime }} Uhr
        </dd>
        <dt>Erwachsene</dt>
        <dd class="text-end font-medium text-highlighted tabular-nums">
          {{ data.training.adultTime }} Uhr
        </dd>
      </dl>
      <p class="mt-3">
        Keine Voranmeldung nötig.
      </p>
    </div>
    <p v-else>
      {{ weekday }}: Jugend {{ data.training.youthTime }} Uhr · Erwachsene {{ data.training.adultTime }} Uhr.
      Keine Voranmeldung nötig.
    </p>
  </template>
</template>
