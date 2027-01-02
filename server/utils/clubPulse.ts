import type { ClubPulseResponse, ClubPulseResultWindow, ClubPulseTeamMatch, ClubPulseWeek, WeekFixture } from '~~/shared/types/clubPulse'
import type { LeagueMatch, LeagueTeamSnapshot } from '~~/shared/types/league'
import { berlinLeagueTime, currentLeagueSeason, hasOpenLeagueResultInRefreshWindow, isLeagueSnapshotStale } from '../../shared/constants/league'

export interface ClubPulseTeamInput {
  path: string
  title: string
  snapshot: LeagueTeamSnapshot
  historyOnly?: boolean
}

interface BuildClubPulseOptions {
  teams: ClubPulseTeamInput[]
  today: string
  generatedAt: string
  configuredTeams?: number
  limit?: number
  includeFixtures?: boolean
}

function latestResultWindow(matches: ClubPulseTeamMatch[]): ClubPulseResultWindow | undefined {
  const latest = matches.find(({ match }) => match.result)
  if (!latest) {
    return
  }

  const date = latest.match.date
  const day = new Date(`${date}T12:00:00Z`)
  const start = new Date(day)
  const end = new Date(day)
  if (day.getUTCDay() === 0) {
    start.setUTCDate(day.getUTCDate() - 1)
  }
  else if (day.getUTCDay() === 6) {
    end.setUTCDate(day.getUTCDate() + 1)
  }
  const from = start.toISOString().slice(0, 10)
  const to = end.toISOString().slice(0, 10)

  const byMeeting = new Map<string, ClubPulseTeamMatch>()
  for (const entry of matches) {
    if (entry.match.result && entry.match.date >= from && entry.match.date <= to) {
      const key = `${entry.team.season}/${entry.match.id}`
      if (!byMeeting.has(key)) {
        byMeeting.set(key, entry)
      }
    }
  }

  return { from, to, matches: [...byMeeting.values()] }
}

// The incoming date is a Berlin calendar label. Shift calendar days in UTC
// so weeks starting or ending at a daylight-saving change stay seven days long.
function weekBounds(date: string) {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)
  const from = day.toISOString().slice(0, 10)
  day.setUTCDate(day.getUTCDate() + 6)
  return { from, to: day.toISOString().slice(0, 10) }
}

const leadTime = 48 * 60 * 60 * 1000

function knownTime(time?: string) {
  return time && time !== '00:00' && /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time) ? time : undefined
}

// Add elapsed hours before converting to Berlin time (also across DST).
// Without a kickoff, wait until the entire match date is within reach.
function withinLeadTime(match: LeagueMatch, horizon: ReturnType<typeof berlinLeagueTime>) {
  const time = knownTime(match.time)
  return match.date < horizon.date || (match.date === horizon.date && !!time && time <= horizon.time)
}

// Don't let a cached selection survive a calendar rollover, the 48-hour
// switch, or the next chance to refresh a late score.
export function canCacheClubPulse(teams: ClubPulseTeamInput[], now: number, seconds: number) {
  const expiry = now + seconds * 1000
  const horizon = berlinLeagueTime(now + leadTime)
  const later = berlinLeagueTime(expiry + leadTime)
  return berlinLeagueTime(now).date === berlinLeagueTime(expiry).date
    && teams.every(({ snapshot }) => !isLeagueSnapshotStale(snapshot, expiry)
      && !hasOpenLeagueResultInRefreshWindow(snapshot, expiry)
      && !snapshot.matches.some(match => withinLeadTime(match, horizon) !== withinLeadTime(match, later)))
}

const scheduleChange = /verlegt|abgesagt|verschoben/iu

export function clubSchedule(teams: ClubPulseTeamInput[], today: string, now: number, expected?: number, archiveSeason?: string) {
  const season = archiveSeason ?? currentLeagueSeason(now)
  const start = `${season.slice(0, 4)}-07-01`
  const end = `${Number(season.slice(0, 4)) + 1}-07-01`
  const current = weekBounds(today)
  const plans = new Map<string, {
    name: string
    matches: LeagueMatch[]
    lastDate: string
    recorded?: string
    complete: boolean
  }>()
  for (const { path, snapshot, historyOnly } of teams) {
    if (snapshot.season !== season || (!archiveSeason && !historyOnly && isLeagueSnapshotStale(snapshot, now))) {
      continue
    }
    const name = snapshot.team.name
    const matches = new Map<string, LeagueMatch>()
    const recorded = historyOnly ? berlinLeagueTime(Date.parse(snapshot.fetchedAt)).date : undefined
    let complete = true
    let lastDate = ''
    for (const match of snapshot.matches) {
      const date = Date.parse(match.date)
      if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== match.date
        || match.date < start || match.date >= end || (match.home !== name && match.away !== name)
        || scheduleChange.test(match.result ?? '')) {
        complete = false
        continue
      }
      // A later round bounds the published plan even when its kickoff is
      // too old to advertise. A past fixture does not need a score.
      if (match.date > lastDate) {
        lastDate = match.date
      }
      if (recorded && (match.date > recorded || (match.date >= current.from && !confirmed(match)))) {
        continue
      }
      matches.set(match.id, { ...match, time: knownTime(match.time) })
    }
    if (matches.size) {
      plans.set(path, { name, matches: [...matches.values()], lastDate, recorded, complete })
    }
  }

  function collect(date: string, previous: boolean): ClubPulseWeek {
    const { from, to } = weekBounds(date)
    const fixtures = new Map<string, WeekFixture>()
    const entries: ClubPulseWeek['teams'] = {}
    for (const [path, { name, matches, lastDate, recorded, complete }] of plans) {
      const games = matches.filter(match => match.date >= from && match.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))
      if (!games.length) {
        // Only infer a historical bye for a closed week covered through
        // Sunday and bracketed by two valid rounds of this team's plan.
        if (recorded && (to > recorded || to >= today)) {
          continue
        }
        if (!complete || !matches.some(m => m.date < from) || lastDate <= to) {
          continue
        }
      }
      if (expected) {
        for (const match of games) {
          // A club derby can appear in both portraits. Never merge adult and youth fixtures.
          const youth = path.startsWith('/mannschaften/mannschaft-jugend-')
          const key = JSON.stringify([youth, match.date, match.home, match.away, match.time])
          const result = confirmed(match) ? match.result : undefined
          const existing = fixtures.get(key)
          if (!existing) {
            fixtures.set(key, { path, own: name, home: match.home, away: match.away, date: match.date, time: match.time, round: match.round, result })
          }
          else {
            if (existing.path !== path) {
              existing.otherPath = path
            }
            existing.result ??= result
          }
        }
      }
      const game = games.findLast(confirmed) ?? games[0]
      entries[path] = game
        ? {
            name,
            count: games.length,
            match: {
              date: game.date,
              time: game.time,
              home: game.home,
              away: game.away,
              result: confirmed(game) ? game.result : undefined,
            },
          }
        : null
    }
    const week: ClubPulseWeek = { from, to, previous, teams: entries }
    if (expected) {
      week.fixtures = [...fixtures.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.path.localeCompare(b.path))
      week.partial = Object.keys(entries).length < expected
    }
    return week
  }

  function confirmed(match: LeagueMatch) {
    return match.status === 'finished' && !!match.result?.trim() && match.date <= today
  }

  const horizon = berlinLeagueTime(now + leadTime)
  const games = [...plans.values()].flatMap(plan => plan.matches).sort((a, b) => a.date.localeCompare(b.date))
  function selected(): ClubPulseWeek {
    if (games.some(game => game.date >= current.from && game.date <= current.to && withinLeadTime(game, horizon))) {
      return collect(today, false)
    }

    // Exactly the two preceding Monday–Sunday weeks. A published fixture
    // still counts while its official result is pending.
    const earliest = new Date(Date.parse(current.from) - 14 * 86_400_000).toISOString().slice(0, 10)
    const previous = games.findLast(game => game.date >= earliest && game.date < current.from)
    if (previous) {
      return collect(previous.date, true)
    }
    const next = games.find(game => game.date >= today)
    return next ? { ...collect(next.date, false), preview: true } : collect(today, false)
  }

  // Browsing spans only the currently cached season. Include intervening
  // empty weeks, without exposing players, full portraits or cache keys.
  function weeks() {
    const chosen = selected()
    // The calendar week remains reachable even if only past results survive.
    const first = games[0]?.date ?? today
    const last = games.at(-1)?.date ?? today
    const result = [chosen]
    while (result[0]!.from > first || result[0]!.from > today) {
      const date = new Date(Date.parse(result[0]!.from) - 7 * 86_400_000)
      result.unshift(collect(date.toISOString().slice(0, 10), false))
    }
    while (result.at(-1)!.to < last || result.at(-1)!.to < today) {
      const date = new Date(Date.parse(result.at(-1)!.from) + 7 * 86_400_000)
      result.push(collect(date.toISOString().slice(0, 10), false))
    }
    return {
      start: chosen.from,
      current: current.from,
      weeks: result.map(({ from, to, fixtures, partial, teams }) => ({
        from,
        to,
        fixtures,
        partial,
        idle: partial ? Object.keys(teams).filter(path => teams[path] === null) : undefined,
      })),
    }
  }

  return { selected, weeks }
}

// Keep the latest results beside the next dates, even across a winter break.
export function directoryFixtures(fixtures: WeekFixture[], today: string) {
  const results = fixtures.filter(game => game.result)
  const next = fixtures.filter(game => !game.result && game.date >= today)
  return [...results.slice(next.length ? -2 : -4), ...next.slice(0, 6)]
}

export function buildClubPulseResponse({
  teams,
  today,
  generatedAt,
  configuredTeams = teams.length,
  limit = 3,
  includeFixtures,
}: BuildClubPulseOptions): ClubPulseResponse {
  const matches = teams.flatMap(({ path, title, snapshot }) => {
    const team = {
      path,
      title,
      name: snapshot.team.name,
      competition: snapshot.team.competition,
      season: snapshot.season,
    }

    return snapshot.matches.filter(match => !scheduleChange.test(match.result ?? '')).map(match => ({ team, match }))
  })

  const upcomingMatches = matches
    .filter(({ match }) => match.status === 'scheduled' && match.date >= today)
    .sort((a, b) => a.match.date.localeCompare(b.match.date) || a.team.title.localeCompare(b.team.title, 'de'))
    .slice(0, limit)

  const finishedMatches = matches
    .filter(({ match }) => match.status === 'finished' && match.date <= today)
    .sort((a, b) => b.match.date.localeCompare(a.match.date) || a.team.title.localeCompare(b.team.title, 'de'))

  return {
    week: clubSchedule(teams, today, Date.parse(generatedAt), includeFixtures ? configuredTeams : undefined).selected(),
    generatedAt,
    configuredTeams,
    availableTeams: teams.length,
    upcomingMatches,
    recentMatches: finishedMatches.slice(0, limit),
    resultWindow: latestResultWindow(finishedMatches),
  }
}
