<script setup lang="ts">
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
  <p v-if="data?.training && weekday">
    {{ weekday }}: Jugend {{ data.training.youthTime }} Uhr · Erwachsene {{ data.training.adultTime }} Uhr.
    Keine Voranmeldung nötig.
  </p>
</template>
