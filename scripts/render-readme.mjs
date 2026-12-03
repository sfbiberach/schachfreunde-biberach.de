import { mkdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright'
import { withNuxtDevServer } from './media-server.mjs'

const outputPath = resolve(process.argv[2] || '.github/assets/readme-homepage.jpg')
const width = 1280
const height = 1240
const byteLimit = 200 * 1024

await mkdir(dirname(outputPath), { recursive: true })

await withNuxtDevServer(async (baseUrl) => {
  const browser = await chromium.launch({ headless: true }).catch((error) => {
    throw new Error('Chromium is required. Run "pnpm exec playwright install chromium" once.', { cause: error })
  })

  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
      reducedMotion: 'reduce',
    })
    await page.route('**/*', route => new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort())
    await page.addInitScript(() => localStorage.setItem('nuxt-color-mode', 'dark'))
    const response = await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    if (!response?.ok()) {
      throw new Error('The local homepage did not return a successful response.')
    }

    await page.getByRole('main').getByRole('heading').first().waitFor()
    const activity = page.locator('#vereinsleben')
    await activity.locator('a[aria-label]').first().waitFor({ state: 'attached' })
    await page.waitForFunction(() => {
      const loaded = [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family)
      return loaded.some(family => family.includes('Lora')) && loaded.some(family => family.includes('Inter'))
    }, undefined, { timeout: 30_000 })

    const crop = await activity.evaluate((section) => {
      const links = [...section.querySelectorAll('a[aria-label]')]
      return {
        count: links.length,
        bottom: Math.ceil(Math.max(...links.map(link => (link.closest('[data-slot="root"]') ?? link).getBoundingClientRect().bottom))) + 24,
        overflow: document.documentElement.scrollWidth > innerWidth,
      }
    })
    if (crop.count !== 4 || crop.overflow || crop.bottom > height) {
      throw new Error(`The homepage overview does not fit the capture (cards: ${crop.count}, bottom: ${crop.bottom}px).`)
    }

    await page.screenshot({
      path: outputPath,
      type: 'jpeg',
      quality: 86,
      clip: { x: 0, y: 0, width, height: crop.bottom },
      animations: 'disabled',
      style: 'nuxt-devtools-frame, nuxt-devtools-anchor, #nuxt-devtools-container, #nuxt-studio { display: none !important; }',
    })
    const { size } = await stat(outputPath)
    if (size > byteLimit) {
      throw new Error(`README image exceeds ${byteLimit / 1024} KiB (${size} bytes).`)
    }
    console.info(`README: ${outputPath} (${width} × ${crop.bottom}, ${size} bytes)`)
  }
  finally {
    await browser.close()
  }
})
