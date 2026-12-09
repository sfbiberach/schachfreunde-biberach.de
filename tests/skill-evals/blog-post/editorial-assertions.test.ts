import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { editorialFailures } from './editorial-assertions.mjs'
import integrationCases from './integration-cases.json'

const long = readFileSync(new URL('./fixtures/editorial-long-report.md', import.meta.url), 'utf8')
const short = readFileSync(new URL('./fixtures/editorial-official-title.md', import.meta.url), 'utf8')
const longReport = { maxTitleLength: 65, titleIncludes: 'König', minH2: 2, toc: true, preserveBody: true }
const shortNote = { keepTitle: true, maxH2: 0, toc: false, preserveBody: true }

function improveLongReport(source: string) {
  return source
    .replace(/^title: .+$/m, 'title: König gewinnt dank besserer Feinwertung')
    .replace('toc: false', 'toc: true')
    .replace('In der vierten Runde trafen', '## Remis im direkten Duell\n\nIn der vierten Runde trafen')
    .replace('In der Schlussrunde gewann', '## Die Buchholzwertung entscheidet\n\nIn der Schlussrunde gewann')
}

describe('editorial benchmark assertions', () => {
  it('catches the original failure mode without imposing one exact headline', () => {
    expect(editorialFailures(long, longReport, long)).toEqual([
      'title did not fit the fixture’s short-headline target',
      'the long report lacks useful H2 sections',
      'table of contents does not match the fixture’s useful structure',
    ])
    expect(editorialFailures(improveLongReport(long), longReport, long)).toEqual([])
  })

  it('groups related sentences by topic without depending on visual lines', () => {
    const fixture = readFileSync(new URL('./fixtures/editorial-paragraph-flow.md', import.meta.url), 'utf8')
    const assertion = integrationCases.find(testCase => testCase.id === 'edit-paragraph-flow')!.expected.contentAssertions[0]!
    const expected = assertion.editorial
    const grouped = fixture.replace('Punktne', 'Punkten').replace('Partien.\n\nIm', 'Partien.\nIm').replace('remis.\n\nAuch', 'remis. Auch').replace('Punkten.\n\nIhren', 'Punkten. Ihren')
    expect(editorialFailures(fixture, expected, fixture)).toContain('related sentences were not grouped into paragraphs')
    expect(editorialFailures(grouped, expected, fixture)).toEqual([])
    const wall = grouped.replace(/(---\n\n)([\s\S]+)$/, (_, head, body) => head + body.replaceAll('\n\n', ' '))
    expect(editorialFailures(wall, expected, fixture)).toEqual([
      'distinct topics were merged into the same paragraph',
      'the requested standalone paragraph was lost',
    ])
  })

  it('does not trade preservation of the prose and score for a nicer layout', () => {
    const changed = improveLongReport(long).replace('| 1 | Mara König | 6,5 | 30,5 |', '| 1 | Mara König | 6,5 | 31,0 |')
    expect(editorialFailures(changed, longReport, long)).toContain('source prose or result table was changed beyond adding H2 headings')
  })

  it('accepts a binding long title and rejects needless headings in a short note', () => {
    expect(editorialFailures(short, shortNote, short)).toEqual([])
    const overedited = short.replace(/^title: .+$/m, 'title: Schnellschachabend').replace('Am Freitag treffen', '## Turnier\n\nAm Freitag treffen')
    expect(editorialFailures(overedited, shortNote, short)).toEqual([
      'explicitly locked title was changed',
      'the short report gained unnecessary H2 sections',
    ])
  })
})
