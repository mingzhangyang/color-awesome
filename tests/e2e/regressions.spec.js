/**
 * Browser regression tests for behaviour that depends on real layout,
 * stacking, focus or clipboard handling. Component logic is covered by
 * tests/integration/regressions.test.js.
 */

import { test, expect } from '@playwright/test'

const COLORS = ['#ff0000', '#00ff00', '#0000ff'].map((hex, index) => {
  const savedAt = new Date(Date.UTC(2026, 0, 10 - index)).toISOString()
  return { id: index + 1, hex, tags: [], isFavorite: false, timestamp: savedAt, createdAt: savedAt }
})

async function openCollection(page) {
  await page.addInitScript((colors) => {
    localStorage.setItem('savedColors', JSON.stringify(colors))
  }, COLORS)
  await page.goto('/collection')
  await expect(page.locator('.color-item')).toHaveCount(3)
}

// Loads an 800x800 image made of 10x10 flat cells, each with its own color.
async function loadGridImage(page) {
  await page.goto('/image-picker')
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 800
    const ctx = canvas.getContext('2d')
    for (let x = 0; x < 10; x += 1) {
      for (let y = 0; y < 10; y += 1) {
        ctx.fillStyle = `rgb(${x * 25}, ${y * 25}, 128)`
        ctx.fillRect(x * 80, y * 80, 80, 80)
      }
    }
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.setInputFiles('#image-input', {
    name: 'grid.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64')
  })
  await expect(page.locator('#canvas-container')).toBeVisible()
}

// Cards used to jump 20px and slide back up here, losing clicks and drags in progress
test('controls stay put when a card scrolls into view', async ({ page }) => {
  await loadGridImage(page)
  const tops = await page.locator('#zoom-in').evaluate(async (button) => {
    button.scrollIntoView({ block: 'center', behavior: 'instant' })
    const seen = new Set()
    for (const start = performance.now(); performance.now() - start < 600;) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      seen.add(Math.round(button.getBoundingClientRect().top))
    }
    return [...seen]
  })
  expect(tops).toHaveLength(1)
})

test('contrast color can be typed', async ({ page }) => {
  await page.goto('/contrast-checker?hex=ffffff')
  const input = page.locator('#contrast-color')
  await input.click()
  await input.press('ControlOrMeta+a')
  await input.pressSequentially('#000000')

  await expect(input).toHaveValue('#000000')
  await expect(page.locator('#contrast-ratio')).toHaveText('21.00:1')
})

test('text can be copied and pasted between fields', async ({ page }) => {
  await page.goto('/convert')
  const hex = page.locator('#hex-input')
  const contrast = page.locator('#contrast-color')
  await hex.fill('#112233')
  await hex.press('ControlOrMeta+a')
  await hex.press('ControlOrMeta+c')
  await hex.fill('#3b82f6')
  await contrast.click()
  await contrast.press('ControlOrMeta+a')
  await contrast.press('ControlOrMeta+v')

  await expect(contrast).toHaveValue('#112233')
  await expect(hex).toHaveValue('#3b82f6')
})

for (const [button, clicks, zoom] of [
  ['#zoom-in', 0, 1],
  ['#zoom-in', 2, 1.2 ** 2],
  ['#zoom-in', 4, 1.2 ** 4],
  ['#zoom-out', 2, 1.2 ** -2]
]) {
  test(`picks the color under the cursor after ${clicks}x ${button}`, async ({ page }) => {
    await loadGridImage(page)
    for (let i = 0; i < clicks; i += 1) await page.click(button)

    const canvas = page.locator('#image-canvas')
    // Wait for the zoom transition to finish
    await expect.poll(async () => (await canvas.boundingBox()).width / 800).toBeCloseTo(zoom, 2)

    // Center of cell (2, 1): image pixel (200, 120)
    await canvas.click({ position: { x: 200 * zoom, y: 120 * zoom } })
    await expect(page.locator('.extracted-color-tile')).toHaveAttribute('data-hex', '#321980')
  })
}

test('Escape closes dialogs but keeps page buttons', async ({ page }) => {
  await page.goto('/image-picker')
  await page.keyboard.press('Control+/')
  await expect(page.locator('#shortcuts-help')).toBeVisible()
  await page.keyboard.press('Escape')

  await expect(page.locator('#shortcuts-help')).toHaveCount(0)
  await expect(page.locator('#extract-palette')).toBeVisible()
  await expect(page.locator('#save-palette')).toHaveCount(1)
})

test('clicking a saved swatch copies it', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write'])
  await openCollection(page)
  await page.locator('.color-swatch-btn').first().click()

  await expect(page.getByText('Copied #ff0000')).toBeVisible()
})

test('swatch actions stay reachable next to the swatch', async ({ page }) => {
  await openCollection(page)
  await page.locator('.edit-color-btn').first().click()
  await page.getByLabel('Tags, separated by commas').fill('brand')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.color-item').first()).toContainText('brand')

  await page.locator('.delete-color-btn').first().click()
  await expect(page.locator('.color-item')).toHaveCount(2)
})

test('command palette items stay clickable after the opening animation', async ({ page }) => {
  await page.goto('/collection')
  await page.keyboard.press('Control+k')
  await expect(page.locator('#command-palette input')).toBeFocused()
  await page.waitForTimeout(700)
  await page.locator('.command-item[data-action="image-picker"]').click()

  await expect(page.locator('#command-palette')).toHaveCount(0)
  await expect(page.locator('.view-content')).toHaveAttribute('data-view', 'image-picker')
})

test('command palette works from the keyboard every time it opens', async ({ page }) => {
  await page.goto('/collection')
  for (const [query, view] of [['image', 'image-picker'], ['tool', 'tools'], ['conv', 'converter']]) {
    await page.keyboard.press('Control+k')
    await page.keyboard.type(query)
    await page.keyboard.press('Enter')
    await expect(page.locator('.view-content')).toHaveAttribute('data-view', view)
    await page.evaluate(() => document.activeElement?.blur())
  }
})

test('clicking inside the shortcuts help keeps it open', async ({ page }) => {
  await page.goto('/convert')
  await page.keyboard.press('Control+/')
  await page.waitForTimeout(700)
  await page.locator('#shortcuts-help h2').click()

  await expect(page.locator('#shortcuts-help')).toBeVisible()
})
