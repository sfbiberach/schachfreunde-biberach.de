<script setup lang="ts">
const appConfig = useAppConfig()
if (appConfig.archiveEnabled && !appConfig.app.search.links?.some(link => link.to === '/chronik')) {
  updateAppConfig({
    app: {
      search: {
        links: [
          ...appConfig.app.search.links ?? [],
          { label: 'Chronik', to: '/chronik', icon: 'i-lucide-archive' },
        ],
      },
    },
  })
}
if (appConfig.archiveEnabled) {
  updateAppConfig({
    app: {
      links: {
        header: (appConfig.app.links.header ?? []).map(item => item.to === '/blog'
          ? {
              ...item,
              defaultOpen: true,
              children: [{ label: 'Chronik', to: '/chronik', icon: 'i-lucide-archive' }],
            }
          : item),
      },
    },
  })
}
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
  robots: appConfig.isolatedReview || appConfig.staging ? 'noindex, nofollow' : 'index, follow',
  twitterCard: 'summary_large_image',
})
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <AppHeader />

    <UMain>
      <NuxtPage />
    </UMain>
    <AppFooter />

    <HContentSearch />
    <HStudioLoginButton v-if="!appConfig.isolatedReview && !appConfig.staging" aria-label="Nuxt Studio öffnen" />
    <NuxtPwaAssets />
  </UApp>
</template>
