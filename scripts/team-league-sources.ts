import type { LeagueSource } from '../shared/types/league'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { parse } from 'yaml'
import { leagueSourceSchema } from '../server/utils/league/schemas'

export async function readTeamLeagueSources(directory: string) {
  const sources: Record<string, LeagueSource & { title: string }> = Object.create(null)

  for (const file of await readdir(directory, { recursive: true })) {
    const extension = extname(file)
    if (extension !== '.md' && extension !== '.yaml') {
      continue
    }

    const source = await readFile(join(directory, file), 'utf8')
    const frontmatter = extension === '.md'
      ? source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
      : source
    const team = frontmatter ? parse(frontmatter) : undefined
    if (team?.published !== true || !team.league) {
      continue
    }

    // Team routes use numbered content filenames with lower-case ASCII slugs.
    const route = file.slice(0, -extension.length).split('/').map(part => part.replace(/^\d+\./, '')).join('/')
    const path = team.path ?? `/mannschaften/${route}`
    if (typeof path !== 'string' || !/^\/mannschaften\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path) || sources[path]) {
      throw new Error(`Invalid or duplicate league team route for ${file}`)
    }
    const league = leagueSourceSchema.parse(team.league)
    sources[path] = { ...league, title: typeof team.title === 'string' && team.title.trim() ? team.title : league.teamName }
  }
  return sources
}
