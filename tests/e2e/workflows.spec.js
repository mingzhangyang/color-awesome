/**
 * End-to-End Tests for Color Awesome
 * Tests complete user workflows and scenarios
 */

import { test, expect } from '@playwright/test'
import { openView } from './helpers.js'

// A 400x200 picture, blue on the left and red on the right, which the picker
// shows enlarged to 800x400. Both colors are multiples of 16, so dominant color
// extraction returns them unchanged.
const BLUE = '#2040c0'
const RED = '#d03030'

async function uploadImage(page) {
  const base64 = await page.evaluate(([left, right]) => {
    const canvas = document.createElement('canvas')
    canvas.width = 400
    canvas.height = 200
    const context = canvas.getContext('2d')
    context.fillStyle = left
    context.fillRect(0, 0, 200, 200)
    context.fillStyle = right
    context.fillRect(200, 0, 200, 200)
    return canvas.toDataURL('image/png').split(',')[1]
  }, [BLUE, RED])
  await page.setInputFiles('#image-input', {
    name: 'two-colors.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64')
  })
  await expect(page.locator('#image-canvas')).toBeVisible()
}

const shownView = (page, view) => page.locator(`.view-content[data-view="${view}"]`)

// Saves the converter's current color, then names and tags it from the toast
async function saveWithDetails(page, hex, name, tags = '') {
  await page.fill('#hex-input', hex)
  await page.click('#save-color')
  await page.getByRole('button', { name: 'Add name' }).last().click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Tags, separated by commas').fill(tags)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('#edit-dialog')).toHaveCount(0)
}

test.describe('Color Awesome E2E Tests', () => {
  test.beforeEach(async ({ page, context }) => {
    // Ads, fonts and analytics are not under test and would make runs depend on the internet
    await context.route((url) => url.hostname !== 'localhost', (route) => route.abort())
    await page.goto('/')
    await expect(page.locator('.view-content')).toBeVisible()
    await expect(page.locator('.skip-link')).toBeAttached()
  })

  test.describe('Color Converter Workflow', () => {
    test('should convert colors between formats', async ({ page }) => {
      // Navigate to converter
      await openView(page, 'converter')
      
      // Wait for converter to load
      await page.waitForSelector('.color-converter')
      
      // Test hex to RGB conversion
      await page.fill('#hex-input', '#ff0000')
      
      // Verify RGB values are updated
      await expect(page.locator('#rgb-r')).toHaveValue('255')
      await expect(page.locator('#rgb-g')).toHaveValue('0')
      await expect(page.locator('#rgb-b')).toHaveValue('0')
      
      // Test RGB to hex conversion
      await page.fill('#rgb-r', '0')
      await page.fill('#rgb-g', '255')
      await page.fill('#rgb-b', '0')
      
      // Verify hex value is updated
      await expect(page.locator('#hex-input')).toHaveValue('#00ff00')
    })

    test('should save color to collection', async ({ page }) => {
      await page.fill('#hex-input', '#7c3aed')
      await page.click('#save-color')

      await expect(page.locator('.toast-item')).toContainText('Saved to My Colors')
      await expect(page.locator('#save-color')).toContainText('Saved')

      await openView(page, 'collection')
      await expect(page.locator('.color-item')).toHaveCount(1)
      await expect(page.locator('.color-item')).toContainText('#7c3aed')
    })

    test('should copy color to clipboard', async ({ page, context, browserName }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-write'])
      await page.fill('#hex-input', '#ff6b35')
      await page.click('#copy-hex')
      await expect(page.locator('.toast-item')).toContainText('HEX copied')

      // Every browser lets a user paste; only Chromium lets a test read the clipboard
      await openView(page, 'image-picker')
      await page.locator('#url-input').press('ControlOrMeta+v')
      await expect(page.locator('#url-input')).toHaveValue('#ff6b35')
    })
  })

  test.describe('Image Color Picker Workflow', () => {
    test('should upload and analyze image', async ({ page }) => {
      await openView(page, 'image-picker')
      await uploadImage(page)
      await page.click('#extract-dominant')

      const tiles = page.locator('.extracted-color-tile')
      await expect(tiles).toHaveCount(2)
      expect((await tiles.evaluateAll((all) => all.map((tile) => tile.dataset.hex))).sort())
        .toEqual([BLUE, RED])
    })

    test('should pick color from image', async ({ page }) => {
      await openView(page, 'image-picker')
      await uploadImage(page)
      await page.click('#image-canvas', { position: { x: 600, y: 200 } })

      await expect(page.locator('.extracted-color-tile')).toHaveAttribute('data-hex', RED)
      await expect(page.locator('#live-color-hex')).toHaveText(RED)
    })

    test('should use eyedropper mode', async ({ page }) => {
      await openView(page, 'image-picker')
      await uploadImage(page)
      const toggle = page.locator('#toggle-eyedropper')
      await toggle.click()
      await expect(toggle).toContainText('Normal Mode')

      await page.hover('#image-canvas', { position: { x: 200, y: 100 } })
      await expect(page.locator('#picker-coordinates')).toHaveText('200, 100')
      await expect(page.locator('#picker-color')).toHaveText(BLUE)

      await toggle.click()
      await expect(toggle).toContainText('Eyedropper')
    })

    test('should zoom in and out', async ({ page }) => {
      await openView(page, 'image-picker')
      await uploadImage(page)
      const level = page.locator('#zoom-level')
      const shownWidth = async () => Math.round((await page.locator('#image-canvas').boundingBox()).width)

      await page.click('#zoom-in')
      await expect(level).toHaveText('120%')
      await expect.poll(shownWidth).toBe(960)

      await page.click('#zoom-out')
      await expect(level).toHaveText('100%')

      await page.click('#zoom-in')
      await page.click('#zoom-in')
      await expect(level).toHaveText('144%')
      await page.click('#zoom-reset')
      await expect(level).toHaveText('100%')
      await expect.poll(shownWidth).toBe(800)
    })
  })

  test.describe('Color Collection Workflow', () => {
    test('should display saved colors', async ({ page }) => {
      // Pre-populate with test data
      await page.evaluate(() => {
        const testColors = [
          { id: '1', hex: '#ff0000', name: 'Red', isFavorite: false, tags: ['primary'] },
          { id: '2', hex: '#00ff00', name: 'Green', isFavorite: true, tags: ['primary', 'nature'] },
          { id: '3', hex: '#0000ff', name: 'Blue', isFavorite: false, tags: ['primary', 'cool'] }
        ]
        localStorage.setItem('savedColors', JSON.stringify(testColors))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Verify colors are displayed
      const colorItems = page.locator('.color-item')
      await expect(colorItems).toHaveCount(3)
      
      // Verify color names
      await expect(page.locator('.color-item').first()).toContainText('Red')
    })

    test('should filter by favorites', async ({ page }) => {
      // Pre-populate with test data
      await page.evaluate(() => {
        const testColors = [
          { id: '1', hex: '#ff0000', name: 'Red', isFavorite: false },
          { id: '2', hex: '#00ff00', name: 'Green', isFavorite: true }
        ]
        localStorage.setItem('savedColors', JSON.stringify(testColors))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Apply favorites filter
      await page.click('button[data-filter="favorites"]')
      
      // Verify only favorite colors are shown
      const visibleItems = page.locator('.color-item:visible')
      await expect(visibleItems).toHaveCount(1)
      await expect(visibleItems).toContainText('Green')
    })

    test('should add and filter by tags', async ({ page }) => {
      await saveWithDetails(page, '#800080', 'Purple', 'secondary, cool')
      await saveWithDetails(page, '#ffd700', 'Gold', 'warm')

      await openView(page, 'collection')
      await expect(page.locator('.color-item')).toHaveCount(2)

      await page.selectOption('#tag-filter', 'cool')
      await expect(page.locator('.color-item')).toHaveCount(1)
      await expect(page.locator('.color-item')).toContainText('Purple')
    })

    test('should reorder colors with drag and drop', async ({ page }) => {
      // Pre-populate with test data
      await page.evaluate(() => {
        const testColors = [
          { id: '1', hex: '#ff0000', name: 'Red' },
          { id: '2', hex: '#00ff00', name: 'Green' }
        ]
        localStorage.setItem('savedColors', JSON.stringify(testColors))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Enable organize mode
      await page.click('.organize-mode-btn')
      
      // Drag and drop (simulate)
      const firstItem = page.locator('.color-item').first()
      const secondItem = page.locator('.color-item').nth(1)
      
      await firstItem.dragTo(secondItem)
      
      // Verify order changed
      await expect(page.locator('.color-item').first()).toContainText('Green')
    })

    test('should search colors', async ({ page }) => {
      // Pre-populate with test data
      await page.evaluate(() => {
        const testColors = [
          { id: '1', hex: '#ff0000', name: 'Bright Red' },
          { id: '2', hex: '#00ff00', name: 'Forest Green' },
          { id: '3', hex: '#0000ff', name: 'Ocean Blue' }
        ]
        localStorage.setItem('savedColors', JSON.stringify(testColors))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Search for colors
      await page.fill('.search-input', 'red')
      
      // Verify search results
      const visibleItems = page.locator('.color-item:visible')
      await expect(visibleItems).toHaveCount(1)
      await expect(visibleItems).toContainText('Bright Red')
    })
  })

  test.describe('Keyboard Shortcuts', () => {
    test('should navigate with number keys', async ({ page }) => {
      for (const [key, view] of [['2', 'image-picker'], ['3', 'collection'], ['4', 'tools'], ['1', 'converter']]) {
        await page.keyboard.press(key)
        await expect(shownView(page, view)).toBeVisible()
      }
    })

    test('should open command palette with Ctrl+K', async ({ page }) => {
      await page.keyboard.press('Control+k')
      
      // Verify command palette opens
      await expect(page.locator('#command-palette')).toBeVisible()
      await expect(page.locator('#command-palette input')).toBeFocused()
      
      // Close with escape
      await page.keyboard.press('Escape')
      await expect(page.locator('#command-palette')).not.toBeVisible()
    })

    test('should show shortcuts help with Ctrl+/', async ({ page }) => {
      await page.keyboard.press('Control+/')
      
      // Verify shortcuts help opens
      await expect(page.locator('#shortcuts-help')).toBeVisible()
      await expect(page.locator('#shortcuts-help')).toContainText('Keyboard Shortcuts')
    })
  })

  test.describe('Mobile Responsiveness', () => {
    test('should show mobile navigation on small screens', async ({ page }) => {
      // Set mobile viewport
      await page.setViewportSize({ width: 375, height: 667 })
      
      // Verify mobile navigation is visible
      await expect(page.locator('.mobile-nav')).toBeVisible()
      
      // Test mobile navigation
      await page.click('.mobile-nav button[data-view="image-picker"]')
      await expect(shownView(page, 'image-picker')).toBeVisible()
    })

    test('should be touch-friendly', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      
      // Verify touch targets are large enough (44px minimum)
      const buttons = page.locator('button')
      const count = await buttons.count()
      
      for (let i = 0; i < count; i++) {
        const button = buttons.nth(i)
        const box = await button.boundingBox()
        if (box) {
          // Firefox can report a 44px box as 43.99999
          expect(box.height).toBeGreaterThanOrEqual(43.99)
          expect(box.width).toBeGreaterThanOrEqual(43.99)
        }
      }
    })
  })

  test.describe('Accessibility', () => {
    test('should have proper ARIA labels', async ({ page }) => {
      // Check for skip links
      await expect(page.locator('.skip-link')).toHaveAttribute('href', '#main-content')
      
      // Check color swatches have proper labels
      const colorSwatches = page.locator('.color-swatch')
      const count = await colorSwatches.count()
      
      for (let i = 0; i < count; i++) {
        const swatch = colorSwatches.nth(i)
        await expect(swatch).toHaveAttribute('aria-label')
        await expect(swatch).toHaveAttribute('role', 'button')
      }
    })

    test('should support keyboard navigation', async ({ page, isMobile }) => {
      // Tab through interactive elements
      await page.keyboard.press('Tab')
      await expect(page.locator('.skip-link')).toBeFocused()
      
      // The top navigation is hidden on phones, so the converter's first field comes next
      await page.keyboard.press('Tab')
      await expect(page.locator(isMobile ? '#hex-input' : 'nav button').first()).toBeFocused()
      
      // Test focus management in modals
      await page.keyboard.press('Control+k')
      await expect(page.locator('#command-palette input')).toBeFocused()
      
      // Tab should stay within modal
      await page.keyboard.press('Tab')
      const focusedElement = page.locator(':focus')
      await expect(focusedElement).toBeVisible()
    })

    test('should work with screen readers', async ({ page }) => {
      // Check for proper heading structure
      await expect(page.locator('h1')).toContainText('Color Awesome')
      
      // Check for descriptive link text
      const links = page.locator('a')
      const count = await links.count()
      
      for (let i = 0; i < count; i++) {
        const link = links.nth(i)
        const text = await link.textContent()
        expect(text?.length).toBeGreaterThan(0)
      }
    })
  })

  test.describe('Performance', () => {
    test('should load within acceptable time', async ({ page }) => {
      const start = Date.now()
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      const loadTime = Date.now() - start
      
      // Should load within 3 seconds
      expect(loadTime).toBeLessThan(3000)
    })

    test('should handle large color collections efficiently', async ({ page }) => {
      // Create large dataset
      await page.evaluate(() => {
        const largeColorSet = Array.from({ length: 1000 }, (_, i) => ({
          id: `color-${i}`,
          hex: `#${Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')}`,
          name: `Color ${i}`,
          isFavorite: i % 10 === 0,
          tags: [`tag-${i % 5}`]
        }))
        localStorage.setItem('savedColors', JSON.stringify(largeColorSet))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Should still be responsive
      const start = Date.now()
      await page.locator('.color-collection').waitFor()
      const renderTime = Date.now() - start
      
      expect(renderTime).toBeLessThan(2000)
    })
  })

  test.describe('Error Handling', () => {
    test('should handle invalid image uploads gracefully', async ({ page }) => {
      await openView(page, 'image-picker')
      const error = page.locator('.toast-item', { hasText: 'could not be read as an image' })

      // A damaged file picked in the file dialog
      await page.setInputFiles('#image-input', {
        name: 'damaged.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('this is not a picture')
      })
      await expect(error).toBeVisible()
      await expect(page.locator('#canvas-container')).toBeHidden()

      // A text file dropped on the upload area
      await expect(error).toHaveCount(0)
      const dataTransfer = await page.evaluateHandle(() => {
        const transfer = new DataTransfer()
        transfer.items.add(new File(['notes'], 'notes.txt', { type: 'text/plain' }))
        return transfer
      })
      await page.dispatchEvent('#upload-area', 'drop', { dataTransfer })
      await expect(error).toBeVisible()
    })

    test('should report an image URL that cannot be loaded', async ({ page }) => {
      const messages = []
      page.on('dialog', (dialog) => {
        messages.push(dialog.message())
        dialog.accept()
      })
      await openView(page, 'image-picker')
      await page.fill('#url-input', 'https://images.example.test/photo.png')
      await page.click('#load-url')

      await expect.poll(() => messages).toEqual([expect.stringContaining('Failed to load image from URL')])
      await expect(page.locator('#load-url')).toHaveText('Load from URL')
      await expect(page.locator('#load-url')).toBeEnabled()
    })
  })

  test.describe('Data Persistence', () => {
    test('should persist colors across sessions', async ({ page, context }) => {
      await saveWithDetails(page, '#ff6b35', 'Orange')

      const later = await context.newPage()
      await page.close()
      await later.goto('/collection')
      await expect(later.locator('.color-item')).toContainText('Orange')
    })

    test('should handle data migration', async ({ page }) => {
      // Set old format data
      await page.evaluate(() => {
        const oldFormatData = [
          { hex: '#ff0000', name: 'Red' }
        ]
        localStorage.setItem('savedColors', JSON.stringify(oldFormatData))
      })
      
      await page.reload()
      await openView(page, 'collection')
      
      // Should still display colors (after migration)
      await expect(page.locator('.color-item')).toContainText('Red')
    })
  })
})
