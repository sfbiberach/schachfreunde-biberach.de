import type { PageHeroProps } from '@nuxt/ui'

export function useTeamOverviewHero() {
  const { app } = useAppConfig()
  const { overviewHero } = app as { overviewHero?: PageHeroProps['ui'] }
  return overviewHero
}
