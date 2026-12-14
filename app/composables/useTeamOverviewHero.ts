import type { PageHeroProps } from '@nuxt/ui'

export function useTeamOverviewHero() {
  const { app, staging } = useAppConfig()
  const { overviewHero } = app as { overviewHero?: PageHeroProps['ui'] }
  return { ...overviewHero, ...staging && { container: 'pb-8 sm:pb-8 lg:pb-8' } }
}
