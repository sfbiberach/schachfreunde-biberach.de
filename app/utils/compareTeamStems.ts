function teamPosition(stem: string) {
  const prefix = stem.split('/').at(-1)?.match(/^(\d+)\./)
  return prefix ? Number(prefix[1]) : Number.MAX_SAFE_INTEGER
}

export function compareTeamStems(a: { stem: string }, b: { stem: string }) {
  return teamPosition(a.stem) - teamPosition(b.stem) || a.stem.localeCompare(b.stem, 'de')
}
