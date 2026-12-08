<script setup lang="ts">
const appConfig = useAppConfig()
const siteName = 'Schachfreunde Heilbronn-Biberach'

const radius = computed(() => `:root { --ui-radius: ${appConfig.theme.radius}rem; }`)
const blackAsPrimary = computed(() => appConfig.theme.blackAsPrimary ? `:root { --ui-primary: black; } .dark { --ui-primary: white; }` : ':root {}')

useHead({
  title: siteName,
  titleTemplate: title => !title || title === siteName ? siteName : `${title} | ${siteName}`,
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    { name: 'theme-color', content: '#171717' },
  ],
  style: [
    { innerHTML: radius, id: 'nuxt-ui-radius', tagPriority: -2 },
    { innerHTML: blackAsPrimary, id: 'nuxt-ui-black-as-primary', tagPriority: -2 },
  ],
  htmlAttrs: {
    lang: 'de',
    dir: 'ltr',
    class: 'scroll-smooth',
  },
})

useSeoMeta({
  author: 'Schachfreunde Heilbronn-Biberach 1978 e. V.',
  description: 'Schachverein in Heilbronn-Biberach für Kinder, Jugendliche und Erwachsene mit regelmäßigem Training, Mannschaftsspielbetrieb und Turnieren.',
  ogSiteName: 'Schachfreunde Heilbronn-Biberach',
  robots: appConfig.isolatedReview ? 'noindex, nofollow' : 'index, follow',
  twitterCard: 'summary_large_image',
})
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <AppHeader />

    <div v-if="appConfig.isolatedReview" class="border-b border-default bg-elevated px-4 py-2 text-center text-sm text-muted">
      Technische Vorschau · Inhalte aus dem Build · Studio deaktiviert
    </div>

    <UMain>
      <NuxtPage />
    </UMain>
    <AppFooter />

    <HContentSearch />
    <HStudioLoginButton v-if="!appConfig.isolatedReview" aria-label="Nuxt Studio öffnen" />
    <NuxtPwaAssets />
  </UApp>
</template>
