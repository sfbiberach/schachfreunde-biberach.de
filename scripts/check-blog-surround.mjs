import assert from 'node:assert/strict'
import process from 'node:process'
import { chromium } from 'playwright'

const site = process.argv[2]
assert(site, 'Usage: node scripts/check-blog-surround.mjs <preview-origin>')

const underlaender = '/blog/article/unterlaender-schachtage-2026'
const heilbronn = '/blog/article/1-heilbronner-schach-960-meisterschaft'
const summer = '/blog/article/biberacher-schach-sommer-2026'
const opener = '/blog/article/auftakt-zum-15-biberacher-schach-sommer'
const clubChampion = '/blog/article/hannes-hellriegel-ist-vereinsmeister-2026'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE })
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const related = page.locator('section[aria-labelledby="related-heading"]')
    const cards = related.locator('a[href^="/blog/article/"]')
    const expected = async (paths) => {
      await related.waitFor()
      await page.waitForFunction(
        (paths) => {
          const links = [...document.querySelectorAll('section[aria-labelledby="related-heading"] a[href^="/blog/article/"]')]
          return JSON.stringify(links.map(link => link.getAttribute('href'))) === JSON.stringify(paths)
        },
        paths,
      )
      assert.equal(await cards.count(), paths.length)
      assert.deepEqual(await related.getByRole('link', { name: 'Alle anzeigen' }).getAttribute('href'), '/blog?category=Verein')
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }

    assert.equal((await page.goto(new URL(underlaender, site).href)).status(), 200)
    await expected([opener, heilbronn])
    await page.evaluate(() => {
      window.__surroundClientTest = true
    })
    const older = cards.nth(1)
    await older.focus()
    assert(await older.evaluate(link => link === document.activeElement))
    await older.press('Enter')
    await page.waitForURL(`**${heilbronn}`)
    await expected([underlaender, summer])
    await cards.nth(1).click()
    await page.waitForURL(`**${summer}`)
    await expected([heilbronn, clubChampion])
    await cards.first().click()
    await page.waitForURL(`**${heilbronn}`)
    await expected([underlaender, summer])
    await cards.first().click()
    await page.waitForURL(`**${underlaender}`)
    await expected([opener, heilbronn])
    assert.equal(await page.evaluate(() => window.__surroundClientTest), true)

    // New articles move the category boundary. Read it from the published list.
    await related.getByRole('link', { name: 'Alle anzeigen' }).click()
    await page.waitForURL('**/blog?category=Verein')
    await page.getByRole('button', { name: 'Verein', exact: true, pressed: true }).waitFor()
    const articles = page.locator('main article a[href^="/blog/article/"]')
    await articles.nth(1).waitFor()
    const [newest, previous] = await articles.evaluateAll(links => links.map(link => link.pathname))
    assert(newest && previous && newest !== previous)
    assert.equal((await page.goto(new URL(newest, site).href)).status(), 200)
    await expected([previous])
    await page.close()
  }
}
finally {
  await browser.close()
}
