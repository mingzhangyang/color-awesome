/**
 * Browser tests for saving and organizing colors: what depends on real
 * navigation, drag and drop, focus and stacking. Component logic is covered by
 * tests/integration/collection.test.js.
 */

import { test, expect } from '@playwright/test'
import { openView } from './helpers.js'

const COLORS = [['#ff0000', 'Tomato'], ['#00ff00', ''], ['#0000ff', 'Ocean']].map(([hex, name], index) => {
  const savedAt = new Date(Date.UTC(2026, 0, 10 - index)).toISOString()
  return { id: index + 1, hex, name, tags: [], isFavorite: false, timestamp: savedAt, createdAt: savedAt }
})

const shownColors = (page) => page.locator('.color-item').evaluateAll((items) => items.map((item) => item.dataset.color))

async function openCollection(page, colors = COLORS) {
  await page.goto('/privacy-policy.html')
  await page.evaluate((value) => localStorage.setItem('savedColors', JSON.stringify(value)), colors)
  await page.goto('/collection')
  await expect(page.locator('.color-item')).toHaveCount(colors.length)
}

test('a color can be saved, named and found again', async ({ page }) => {
  await page.goto('/convert')
  await page.locator('#hex-input').fill('#ff6b35')
  await page.locator('#save-color').click()
  await page.getByRole('button', { name: 'Add name' }).click()
  await expect(page.getByLabel('Name')).toBeFocused()
  await page.keyboard.type('Sunset 1')
  await page.keyboard.press('Enter')
  await expect(page.locator('#edit-dialog')).toHaveCount(0)
  await expect(page.locator('#save-color')).toContainText('Saved')

  await openView(page, 'collection')
  await page.locator('#search-input').fill('sunset')
  await expect(page.locator('.color-item')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.color-item')).toContainText('Sunset 1')
})

test('a saved color opens in the converter, and Back returns to the collection', async ({ page }) => {
  await openCollection(page)
  await page.locator('.edit-color-btn').first().click()
  await page.getByRole('button', { name: 'Open in Converter' }).click()
  await expect(page.locator('#hex-input')).toHaveValue('#ff0000')
  expect(new URL(page.url()).searchParams.get('hex')).toBe('#ff0000')

  await page.goBack()
  await expect(page.locator('.color-item')).toHaveCount(3)
})

test('colors can be dragged into a lasting order', async ({ page }) => {
  await openCollection(page)
  // In automated Firefox the content area sometimes moves on screen during a test
  // (cause unknown) and a click made then is lost, so make sure the mode is on
  const organize = page.locator('#toggle-drag-mode')
  await expect(async () => {
    if (await organize.getAttribute('aria-pressed') !== 'true') await organize.click()
    await expect(organize).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 })
  }).toPass()
  await page.locator('.color-item').first().dragTo(page.locator('.color-item').nth(2))
  await expect.poll(() => shownColors(page)).toEqual(['#00ff00', '#0000ff', '#ff0000'])

  await page.reload()
  await expect.poll(() => shownColors(page)).toEqual(['#00ff00', '#0000ff', '#ff0000'])
})

test('deleting can be undone, also from another view', async ({ page }) => {
  await openCollection(page)
  await page.locator('.delete-color-btn').nth(1).click()
  await expect(page.locator('.color-item')).toHaveCount(2)
  await openView(page, 'converter')
  await openView(page, 'collection')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => shownColors(page)).toEqual(['#ff0000', '#00ff00', '#0000ff'])
})

test('the edit dialog keeps focus and ignores page shortcuts', async ({ page }) => {
  await openCollection(page)
  await page.locator('.edit-color-btn').first().click()
  for (let i = 0; i < 15; i += 1) {
    await page.keyboard.press(i % 4 === 3 ? 'Shift+Tab' : 'Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement.closest('#edit-dialog')))).toBe(true)
  }
  await page.getByText('Saved on').click()
  await page.keyboard.press('1')
  await expect(page.locator('.view-content')).toHaveAttribute('data-view', 'collection')

  await page.keyboard.press('Escape')
  await expect(page.locator('#edit-dialog')).toHaveCount(0)
  await expect(page.locator('.edit-color-btn').first()).toBeFocused()
})

test('two open tabs stay in sync', async ({ page, context }) => {
  await openCollection(page)
  const other = await context.newPage()
  await other.goto('/collection')
  await other.locator('.delete-color-btn').first().click()
  await expect.poll(() => shownColors(page)).toEqual(['#00ff00', '#0000ff'])
})

test('colors can be selected and turned into a palette on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 })
  await openCollection(page)
  const sizes = await page.locator('.color-item button, .filter-btn, .view-toggle').evaluateAll((buttons) => (
    buttons.map((button) => button.getBoundingClientRect()).map(({ width, height }) => Math.round(Math.min(width, height)))
  ))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)

  await page.locator('#toggle-select-mode').click()
  await page.locator('.color-swatch-btn').nth(0).click()
  await page.locator('.color-swatch-btn').nth(2).click()
  await page.getByRole('button', { name: 'Create palette' }).click()
  await page.getByLabel('Name').fill('Duo')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'View' }).click()

  await expect(page.locator('.palette-item')).toContainText('Duo')
  await expect(page.locator('.palette-color-tile')).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
})
