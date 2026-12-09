import { readdir, readFile } from 'node:fs/promises'
import { dirname, extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { archiveSourceSchema } from './historical-archive.ts'

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const contentDir = resolve(projectDir, 'content')
const manifestPath = resolve(projectDir, '.nuxt/content/manifest.ts')

const collectionMatchers = [
  ['landing', path => path === 'index.yaml'],
  ['user', path => path.startsWith('users/')],
  ['snippet', path => path.startsWith('snippets/')],
  ['content', path => path.startsWith('legal/')],
  ['page', path => path.startsWith('pages/')],
  ['article', path => path.startsWith('blog/article/')],
  ['team', path => path.startsWith('mannschaften/')],
  ['tournament', path => path.startsWith('turniere/')],
]

const requiredFields = {
  article: ['published'],
  content: ['toc'],
  page: ['toc'],
  landing: ['hero'],
  team: ['published', 'toc'],
  tournament: ['published', 'toc'],
  user: ['username'],
}

const orderedMetadataCollections = new Set(['article', 'team', 'tournament'])

const fieldValidators = {
  boolean: value => typeof value === 'boolean',
  date: value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
  integer: value => Number.isInteger(value),
  json: value => value !== undefined,
  number: value => typeof value === 'number' && Number.isFinite(value),
  string: value => typeof value === 'string',
}

async function findContentFiles(directory = contentDir) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const path = resolve(directory, entry.name)

    if (entry.isDirectory()) {
      files.push(...await findContentFiles(path))
    }
    else if (/\.(?:json|md|ya?ml)$/.test(entry.name)) {
      files.push(path)
    }
  }

  return files
}

function parseMarkdownFrontmatter(source) {
  const match = source.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  return match ? parseYaml(match[1]) : {}
}

function parseContentFile(path, source) {
  switch (extname(path)) {
    case '.json':
      return JSON.parse(source)
    case '.md':
      return parseMarkdownFrontmatter(source)
    case '.yaml':
    case '.yml':
      return parseYaml(source)
    default:
      return {}
  }
}

function resolveCollection(path) {
  return collectionMatchers.find(([, matches]) => matches(path))?.[0]
}

function parseManifest(source) {
  const marker = 'export default '
  const start = source.indexOf(marker)

  if (start === -1) {
    throw new Error('Generated Nuxt Content manifest has an unexpected format.')
  }

  return JSON.parse(source.slice(start + marker.length))
}

function expectedMetadataOrder(document) {
  return Object.keys(document).sort((left, right) => {
    if (left === 'title') {
      return -1
    }
    if (right === 'title') {
      return 1
    }
    return left.localeCompare(right, 'en')
  })
}

const manifest = parseManifest(await readFile(manifestPath, 'utf8'))
const errors = []
const files = await findContentFiles()

for (const file of files) {
  const contentPath = relative(contentDir, file).replace(/\\/g, '/')
  if (/^archiv\/quellen\/[^/]+\.md$/.test(contentPath)) {
    const source = await readFile(file, 'utf8')
    const document = parseContentFile(file, source) || {}
    const archive = archiveSourceSchema.safeParse(document)
    if (!archive.success) {
      errors.push(...archive.error.issues.map(issue => `${contentPath}: ${issue.path.join('.')}: ${issue.message}.`))
    }
    const body = source.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '').replace(/<!--[\s\S]*?-->/g, '').trim()
    if (document.archiveArticle === true && document.archiveOriginal !== true) {
      errors.push(`${contentPath}: compare the complete article with its original source before setting archiveOriginal.`)
    }
    if (document.archiveArticle !== true && body) {
      errors.push(`${contentPath}: archive source notices must not contain article prose.`)
    }
    if (document.archiveArticle === true && !body) {
      errors.push(`${contentPath}: archive articles must contain an article body.`)
    }
    continue
  }
  const collectionName = resolveCollection(contentPath)

  if (!collectionName) {
    errors.push(`${contentPath}: file is not assigned to a known collection.`)
    continue
  }

  try {
    const document = parseContentFile(file, await readFile(file, 'utf8')) || {}
    const fields = manifest[collectionName]?.fields

    if (!fields) {
      errors.push(`${contentPath}: generated schema for collection "${collectionName}" is missing.`)
      continue
    }

    for (const field of requiredFields[collectionName] || []) {
      if (document[field] === undefined) {
        errors.push(`${contentPath}: required field "${field}" is missing.`)
      }
    }

    if (orderedMetadataCollections.has(collectionName)) {
      const actualOrder = Object.keys(document)
      const expectedOrder = expectedMetadataOrder(document)

      if (actualOrder.join('\0') !== expectedOrder.join('\0')) {
        errors.push(`${contentPath}: metadata fields must start with "title" and continue alphabetically; expected ${expectedOrder.join(', ')}.`)
      }
    }

    for (const [field, value] of Object.entries(document)) {
      const type = fields[field]

      if (!type) {
        errors.push(`${contentPath}: field "${field}" is not declared in the ${collectionName} collection schema.`)
        continue
      }

      const validate = fieldValidators[type]

      if (!validate) {
        errors.push(`${contentPath}: generated field type "${type}" for "${field}" is not supported by the validator.`)
      }
      else if (!validate(value)) {
        errors.push(`${contentPath}: field "${field}" must be ${type}, received ${Array.isArray(value) ? 'array' : typeof value}.`)
      }
    }
  }
  catch (error) {
    errors.push(`${contentPath}: ${error.message}`)
  }
}

if (errors.length) {
  throw new Error(`Content schema validation failed:\n\n${errors.join('\n')}`)
}

console.log(`Validated ${files.length} content files against the generated Nuxt Content manifest.`)
