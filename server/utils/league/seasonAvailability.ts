import type { RequestEvent } from 'nuxt/server'

type Availability = 'available' | 'unavailable'

// Verified before the availability index existed. No URLs or annual season configuration live here.
const verifiedHistory: Record<string, Record<string, Availability>> = {
  'mannschaft-1': {
    '2023/24': 'unavailable',
    '2024/25': 'available',
    '2025/26': 'available',
  },
}

const prefix = (slug: string) => `nuliga:season-availability:${slug}`

export async function readSeasonAvailability(slug: string): Promise<Record<string, Availability>> {
  const values = { ...verifiedHistory[slug] }
  const store = useStorage('cache')
  try {
    const keys = await store.getKeys(prefix(slug))
    for (const { key, value } of await store.getItems<Availability>(keys)) {
      const match = key.match(/:(20\d{2})-(\d{2})$/u)
      if (match && (value === 'available' || value === 'unavailable')) {
        values[`${match[1]}/${match[2]}`] = value
      }
    }
  }
  catch {
    // The verified baseline remains usable during a KV outage.
  }
  return values
}

export function recordSeasonAvailability(event: RequestEvent, slug: string, season: string, availability: Availability) {
  const store = useStorage('cache')
  const key = `${prefix(slug)}:${season.replace('/', '-')}`
  const save = (async () => {
    if (await store.getItem(key) !== availability) {
      await store.setItem(key, availability)
    }
  })().catch((error: unknown) => console.warn('[season availability]', error))

  if ('waitUntil' in event && typeof event.waitUntil === 'function') {
    event.waitUntil(save)
  }
}
