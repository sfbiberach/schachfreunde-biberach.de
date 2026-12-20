export interface HomeCalendarEvent {
  occurrenceId?: string
  title: string
  start: string
  end: string
  allDay: boolean
  location?: string
  description?: string
  eventUrl?: string
}

export interface HomeCalendarPreview {
  events: HomeCalendarEvent[]
  fetchedAt: string
  source: 'feed' | 'cache'
  stale: boolean
}
