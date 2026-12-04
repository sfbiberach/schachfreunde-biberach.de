<script setup lang="ts">
defineProps<{ layout?: 'rows' }>()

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
    <div v-if="layout === 'rows'">
      <dl class="space-y-0.5 lg:grid lg:grid-cols-[max-content_1fr] lg:gap-x-5 lg:gap-y-1 lg:space-y-0">
        <div class="flex flex-wrap justify-between gap-x-3 lg:col-span-2 lg:grid lg:grid-cols-subgrid lg:gap-x-5">
          <dt>Jugend</dt>
          <dd class="text-highlighted">
            {{ weekday }}, {{ data.training.youthTime }} Uhr
          </dd>
        </div>
        <div class="flex flex-wrap justify-between gap-x-3 lg:col-span-2 lg:grid lg:grid-cols-subgrid lg:gap-x-5">
          <dt>Erwachsene</dt>
          <dd class="text-highlighted">
            {{ weekday }}, {{ data.training.adultTime }} Uhr
          </dd>
        </div>
      </dl>
      <p class="mt-1">
        Keine Voranmeldung nötig.
      </p>
    </div>
    <p v-else>
      {{ weekday }}: Jugend {{ data.training.youthTime }} Uhr · Erwachsene {{ data.training.adultTime }} Uhr.
      Keine Voranmeldung nötig.
    </p>
  </template>
</template>
