<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const missing = computed(() => props.error.statusCode === 404)
const title = computed(() => missing.value ? 'Seite nicht gefunden' : 'Seite gerade nicht verfügbar')
useHead({
  htmlAttrs: { lang: 'de' },
  title,
})
useSeoMeta({ robots: 'noindex, nofollow' })

function retry() {
  window.location.reload()
}
</script>

<template>
  <UApp>
    <UError :error="{ statusCode: error.statusCode, statusMessage: title }" class="min-h-svh px-4">
      <template #message>
        {{ missing ? 'Der Link ist möglicherweise veraltet oder die Seite wurde verschoben.' : 'Bitte prüfe deine Internetverbindung oder versuche es später erneut.' }}
      </template>
      <template #links>
        <UButton v-if="!missing" @click="retry">
          Erneut versuchen
        </UButton>
        <UButton to="/" external :color="missing ? 'primary' : 'neutral'" :variant="missing ? 'solid' : 'outline'">
          Zur Startseite
        </UButton>
      </template>
    </UError>
  </UApp>
</template>
