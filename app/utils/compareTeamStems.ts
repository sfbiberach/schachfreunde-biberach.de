function teamPosition(stem: string) {
  const prefix = stem.split('/').at(-1)?.match(/^(\d+)\./)
  return prefix ? Number(prefix[1]) : Number.MAX_SAFE_INTEGER
}

export function teamOrderKey(stem: string) {
  return `${String(teamPosition(stem)).padStart(16, '0')}:${stem}`
}

export function compareTeamStems(a: { stem: string }, b: { stem: string }) {
  const first = teamOrderKey(a.stem)
  const second = teamOrderKey(b.stem)
  return first < second ? -1 : first > second ? 1 : 0
}
