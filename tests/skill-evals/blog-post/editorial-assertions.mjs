import { parse } from 'yaml'

function splitArticle(source) {
  const normalized = source.replace(/\r\n/g, '\n')
  const closingDelimiter = normalized.indexOf('\n---\n', 4)
  if (!normalized.startsWith('---\n') || closingDelimiter < 0) {
    throw new Error('article frontmatter is missing')
  }
  return {
    metadata: parse(normalized.slice(4, closingDelimiter)),
    body: normalized.slice(closingDelimiter + 5),
  }
}

function proseWithoutHeadings(body) {
  return body.replace(/^ {0,3}##[ \t][^\n]*\n?/gm, '').replace(/\n(?:[ \t]*\n)+/g, '\n\n').trim()
}

// These are per-fixture assertions, not a global publishing gate.
export function editorialFailures(source, expectation, original) {
  const { metadata, body } = splitArticle(source)
  const failures = []
  const title = typeof metadata.title === 'string' ? metadata.title : ''
  if (expectation.maxTitleLength !== undefined && (!title || [...title].length > expectation.maxTitleLength)) {
    failures.push('title did not fit the fixture’s short-headline target')
  }
  if (expectation.titleIncludes && !title.includes(expectation.titleIncludes)) {
    failures.push('title obscured the main result')
  }
  if (expectation.keepTitle && title !== splitArticle(original).metadata.title) {
    failures.push('explicitly locked title was changed')
  }
  const headings = body.match(/^ {0,3}##[ \t]+\S/gm)?.length ?? 0
  if (expectation.minH2 !== undefined && headings < expectation.minH2) {
    failures.push('the long report lacks useful H2 sections')
  }
  if (expectation.maxH2 !== undefined && headings > expectation.maxH2) {
    failures.push('the short report gained unnecessary H2 sections')
  }
  if (expectation.toc !== undefined && (metadata.toc === true) !== expectation.toc) {
    failures.push('table of contents does not match the fixture’s useful structure')
  }
  if (expectation.preserveBody && proseWithoutHeadings(body) !== proseWithoutHeadings(splitArticle(original).body)) {
    failures.push('source prose or result table was changed beyond adding H2 headings')
  }
  if (expectation.paragraphGroups || expectation.standaloneParagraphs) {
    // Fixture-specific anchors; Markdown soft wraps do not start a new paragraph.
    const paragraphs = body.trim().split(/\n(?:[ \t]*\n)+/).map(block => block.replace(/\s+/g, ' '))
    const groupIndexes = (expectation.paragraphGroups ?? []).map(group =>
      paragraphs.findIndex(paragraph => group.every(anchor => paragraph.includes(anchor))),
    )
    if (groupIndexes.some(index => index < 0)) {
      failures.push('related sentences were not grouped into paragraphs')
    }
    const matched = groupIndexes.filter(index => index >= 0)
    if (new Set(matched).size !== matched.length) {
      failures.push('distinct topics were merged into the same paragraph')
    }
    if (expectation.standaloneParagraphs?.some(sentence => !paragraphs.includes(sentence))) {
      failures.push('the requested standalone paragraph was lost')
    }
  }
  return failures
}
