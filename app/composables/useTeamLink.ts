import { useMounted } from '@vueuse/core'

// Prerendered links have no query until the browser has hydrated the page.
export function useTeamLink() {
  const route = useRoute()
  const ready = useMounted()

  const tab = computed(() => {
    const { bereich } = route.query
    const tab = route.query.tab ?? route.meta.teamTab
    if (tab === 'lineup' || tab === 'standings') {
      return tab
    }
    return bereich === 'aufstellung' ? 'lineup' : bereich === 'tabelle' ? 'standings' : undefined
  })

  function teamLink(path: string) {
    return ready.value && tab.value ? `${path}?tab=${tab.value}` : path
  }

  return { tab, teamLink }
}
