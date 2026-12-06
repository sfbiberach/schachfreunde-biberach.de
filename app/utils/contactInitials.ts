const titlePrefix = /^(?:(?:prof|dr|dipl|mag)(?:(?:\.?-|\.)\p{L}+)*\.?|(?:med|jur|phil|rer|nat|habil|mult|h\.c)\.)$/iu

export function contactInitials(name: string) {
  const parts = name.trim().split(/\s+/u)
  while (parts.length > 1 && titlePrefix.test(parts[0]!)) {
    parts.shift()
  }

  const first = Array.from(parts[0] ?? '')[0] ?? ''
  const last = parts.length > 1 ? Array.from(parts.at(-1)!)[0] : ''
  return `${first}${last}`.toLocaleUpperCase('de-DE')
}
