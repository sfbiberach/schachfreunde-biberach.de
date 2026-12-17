import { readdirSync, readFileSync } from 'node:fs'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const reports = new Set([
  'dvm-u14-2016',
  'ergebnisse-6-biberach-jugend-pokalturnier',
  'ergebnisse-7-biber-jugend-cup',
  'biber-jugend-cup-pokal',
  'bw-jugendblitzmeisterschaft',
  'wvmm-2018',
  'bw-mannschaftsfinale-u16',
  'ergebnisse-8-biberach-jugend-pokalturnier',
  'ergebnisse-9-biber-jugend-cup',
  'lizenzverlängerung-in-ruit',
  '9-biber-jugend-cup-dank-und-ausblick',
  'biberach-holt-meistertitel',
  'jugendopen-untergrombach-2019',
  'karlsruher-jugend-open-2019',
  'jugendbundesliga-sued',
  '11-biber-jugend-cup-2021-ergebnisse',
  'tg-forchtenberg-1-sf-hn-biberach-2',
  'sf-hn-biberach-1-sc-ingersheim-1',
  'vjl-sf-hn-biberach-1-sf-hn-biberach-2',
  'sf-hn-biberach-1-tsv-willsbach-1',
  'sf-hn-biberach-2-sv-bad-friedrichshall-1',
  'bjem-2022',
  'sf-hn-biberach-2-sc-bt-bad-wimpfen-2',
  'wjem-2022',
  'sf-hn-biberach-1-sk-bebenhausen-2',
])

export const archiveRoutes = { index: '/chronik', sources: '/chronik/quellen', reports: '/chronik/berichte' }
export const stagingCiBranch = 'staging/archive'

export function isArchiveBuild(target: string | undefined, branch: string | undefined, workersCi?: string) {
  return target === 'staging' && (workersCi === '1' ? branch === stagingCiBranch : !workersCi && !branch)
}

export const archiveEnabled = isArchiveBuild(process.env.SFB_BUILD_TARGET, process.env.WORKERS_CI_BRANCH, process.env.WORKERS_CI)

export function archivePrerenderRoutes() {
  const sourceDir = fileURLToPath(new URL('../content/archiv/quellen/', import.meta.url))
  const sourcePaths = readdirSync(sourceDir, { recursive: true, encoding: 'utf8' })
    .filter(file => file.endsWith('.md'))
    .map(file => `${archiveRoutes.sources}/${file.slice(0, -3).replaceAll('\\', '/')}`)
  const reportPaths = [...reports].map(slug =>
    `${archiveRoutes.reports}/${slug.normalize('NFD').replace(/\p{M}/gu, '')}`,
  )
  return [...sourcePaths, ...reportPaths]
}

export const archiveSourceSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1).max(500),
  date: z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/),
  sourceTitle: z.string().trim().min(1),
  issuePath: z.string().regex(/^\/chronik\/quellen\/ausgabe-\d{4}-\d{2}-\d{2}(?:#[a-z0-9_-]+)?$/u).optional(),
  sourceUrl: z.url().refine((value) => {
    const url = URL.parse(value)
    return url?.protocol === 'https:' && !url.hash && !url.username && !url.password
  }).optional(),
  sourcePage: z.number().int().positive().optional(),
  sourceEndPage: z.number().int().positive().optional(),
  archiveArticle: z.boolean().optional(),
  archiveOriginal: z.boolean().optional(),
  readingMinutes: z.number().int().positive().optional(),
  topics: z.array(z.string().trim().min(1)).optional(),
  author: z.string().trim().min(1).optional(),
  authors: z.array(z.string().trim().min(1)).min(1).optional(),
  category: z.string().trim().min(1).optional(),
}).superRefine((entry, context) => {
  if (entry.issuePath && entry.archiveArticle) {
    context.addIssue({ code: 'custom', path: ['issuePath'], message: 'Only a source notice can refer to an existing issue' })
  }
  if (!entry.sourceUrl && entry.archiveArticle !== true) {
    context.addIssue({ code: 'custom', path: ['sourceUrl'], message: 'A source notice requires a working source URL' })
  }
  if (entry.sourceUrl && /\.pdf$/i.test(URL.parse(entry.sourceUrl)?.pathname ?? '') && !entry.sourcePage) {
    context.addIssue({ code: 'custom', path: ['sourcePage'], message: 'A PDF requires an opening page' })
  }
  if (entry.sourceEndPage && (!entry.sourcePage || entry.sourceEndPage < entry.sourcePage)) {
    context.addIssue({ code: 'custom', path: ['sourceEndPage'], message: 'The final page cannot precede the opening page' })
  }
})

export function archiveCollectionSource(kind: 'sources' | 'reports') {
  const prefix = archiveRoutes[kind]
  if (!archiveEnabled) {
    throw new Error('Archive collections can only be loaded by staging')
  }
  if (kind === 'sources') {
    return { include: 'archiv/quellen/**/*.md', prefix }
  }
  const directory = new URL('../content/blog/article/', import.meta.url)
  const files = readdirSync(fileURLToPath(directory)).filter(file => file.endsWith('.md'))
  const selected = new Set([...reports].map((slug) => {
    const matches = files.filter(file => file.replace(/^\d+\./, '').replace(/\.md$/, '') === slug)
    const file = matches[0]
    if (matches.length !== 1 || !file) {
      throw new Error(`Expected one archive report for ${slug}`)
    }
    const frontmatter = readFileSync(new URL(file, directory), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1]
    if (!frontmatter || !/^published:\s*false\s*$/m.test(frontmatter)) {
      throw new Error(`Archive report ${slug} must still be unpublished`)
    }
    return file
  }))
  return {
    include: 'blog/article/*.md',
    exclude: files.filter(file => !selected.has(file)).map(file => `blog/article/${file}`),
    prefix,
  }
}
