// The all-team directory is a union. Never use it as a team's own history.
export function useLeagueSeasons(team: string) {
  const seasons = useState<string[]>(`league-seasons:${team}`, () => [])
  const expires = useState(`league-seasons-expires:${team}`, () => 0)
  const partial = useState(`league-seasons-partial:${team}`, () => false)
  const loading = ref(false)
  const error = ref(false)

  async function load() {
    if (loading.value || expires.value > Date.now()) {
      return
    }
    loading.value = true
    error.value = false
    try {
      const result = await $fetch('/api/league/seasons', { query: { team }, retry: 0, timeout: 12_000 })
      seasons.value = result.seasons
      partial.value = result.partial
      expires.value = Date.now() + (result.partial ? 5 : 30) * 60_000
    }
    catch {
      error.value = true
    }
    finally {
      loading.value = false
    }
  }

  return { seasons, loading, partial, error, load }
}
