import { describe, expect, it } from 'vitest'
import {
  createSiteCardProps,
  createSiteSocialAlt,
  resolveSiteSocialFormat,
  siteSocialDimensions,
} from '../shared/utils/siteSocialCard'

describe('site social cards', () => {
  it('defines the three supported output sizes', () => {
    expect(siteSocialDimensions).toEqual({
      og: { width: 1200, height: 630 },
      square: { width: 1080, height: 1080 },
      portrait: { width: 1080, height: 1350 },
    })
    expect(resolveSiteSocialFormat('portrait')).toBe('portrait')
    expect(resolveSiteSocialFormat('unsupported')).toBe('og')
  })

  it('maps a youth article with its explicit image and date', () => {
    const card = createSiteCardProps({
      title: 'Biber-Jugend-Cup',
      description: 'Ein Turnierbericht aus der Jugendarbeit.',
      category: 'Jugend',
      date: '2026-03-17',
      image: { src: '/article.jpg', alt: 'Jugendliche beim Schach', position: 'center top' },
    }, { kind: 'article', format: 'og' })

    expect(card).toMatchObject({
      accent: '#f97316',
      accentName: 'jugend',
      eyebrow: 'Jugend',
      image: '/article.jpg',
      imageAlt: 'Jugendliche beim Schach',
      imagePosition: 'center top',
      meta: '17. März 2026',
    })
  })

  it.each(['1. Mannschaft', '4. Mannschaft', '1. Jugendmannschaft', '2. Jugendmannschaft'])('uses club blue for %s', (title) => {
    const team = createSiteCardProps({ title, category: title.includes('Jugend') ? 'Jugend' : 'Mannschaft' }, { kind: 'team' })

    expect(team).toMatchObject({ accent: '#3b82f6', accentName: 'mannschaft' })
  })

  it('keeps the category accent for team articles', () => {
    const article = createSiteCardProps({ category: 'Mannschaft' }, { kind: 'article' })

    expect(article.accent).toBe('#22c55e')
  })

  it('maps team and tournament metadata', () => {
    const team = createSiteCardProps({
      title: '1. Mannschaft',
      league: { season: '2025/26' },
    }, { kind: 'team' })
    const tournament = createSiteCardProps({
      title: 'Biber-Jugend-Cup',
      date: '2027-03-06',
      dateEnd: '2027-03-06',
      location: { name: 'Böllingertalhalle' },
    }, { kind: 'tournament' })

    expect(team).toMatchObject({ accentName: 'mannschaft', meta: 'Saison 2025/26' })
    expect(tournament.meta).toBe('6. März 2027 · Böllingertalhalle')
  })

  it('never promotes generic page images and provides accessible fallback text', () => {
    const source = { title: 'Kontakt', image: { src: '/not-a-cover.jpg' } }
    const card = createSiteCardProps(source, { kind: 'page' })

    expect(card.image).toBeUndefined()
    expect(card.eyebrow).toBe('Information')
    expect(createSiteSocialAlt(source)).toBe('Kontakt – Schachfreunde Heilbronn-Biberach')
  })

  it('uses distinct context labels for landing and top-level pages', () => {
    const landing = createSiteCardProps({ title: 'Schachfreunde Heilbronn-Biberach' }, { kind: 'landing' })
    const overview = createSiteCardProps({ title: 'Mannschaften' }, { kind: 'page', eyebrow: 'Spielbetrieb' })

    expect(createSiteSocialAlt(landing)).toBe('Schachfreunde Heilbronn-Biberach')
    expect(createSiteSocialAlt(null)).toBe('Schachfreunde Heilbronn-Biberach')
    expect(landing.eyebrow).toBe('Schachverein')
    expect(overview.eyebrow).toBe('Spielbetrieb')
  })

  it('labels individual squares with the competition and current season', () => {
    const team = { title: '1. Jugendmannschaft', league: { season: '2026/27', competition: 'Verbandsjugendliga Württemberg U20' } }
    const card = createSiteCardProps(team, { kind: 'team', format: 'square' })
    expect(card).toMatchObject({
      title: team.title,
      eyebrow: 'Saison 2026/27',
      description: team.league.competition,
      accent: '#3b82f6',
    })
    expect(createSiteCardProps({ title: team.title }, { kind: 'team', format: 'square' })).toMatchObject({
      eyebrow: 'Spielbetrieb',
      description: 'Spielplan, Aufstellung und Tabelle',
    })
  })

  it('keeps the same club branding on article squares without changing wide cover images', () => {
    const source = { title: 'Turnier', category: 'Jugend', date: '2026-03-07', image: { src: '/article.jpg' } }
    const card = createSiteCardProps(source, { kind: 'article', format: 'square' })
    expect(card).toMatchObject({ title: 'Turnier', eyebrow: 'Jugend', description: '7. März 2026', accent: '#3b82f6' })
    expect(card.image).toBeUndefined()
    expect(createSiteCardProps(source, { kind: 'article' }).image).toBe('/article.jpg')
  })

  it('keeps long copy inside the template limits', () => {
    const card = createSiteCardProps({
      title: 'Ein sehr langer Titel '.repeat(10),
      description: 'Eine sehr lange Beschreibung '.repeat(20),
    }, { kind: 'article', format: 'og' })

    expect(card.title.length).toBeLessThanOrEqual(92)
    expect(card.description.length).toBeLessThanOrEqual(155)
    expect(card.title.endsWith('…')).toBe(true)
  })
})
