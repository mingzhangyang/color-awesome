/**
 * Regression tests that run the real components from src/.
 * Behaviour that depends on layout (stacking, zoom, real clipboard) is covered
 * by tests/e2e/regressions.spec.js.
 */

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { ColorConverter } from '../../src/components/ColorConverter.js'
import { ColorCollection } from '../../src/components/ColorCollection.js'
import { ImageColorPicker } from '../../src/components/ImageColorPicker.js'
import { KeyboardShortcuts } from '../../src/utils/KeyboardShortcuts.js'

const MARKUP = '"><img src=x onerror="window.__xss=1">'

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear()
  }
}

function mount(component) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  component.render(container)
  return container
}

function typeInto(input, value) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function press(target, key, options = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  target.dispatchEvent(event)
  return event
}

const readStored = (key) => JSON.parse(localStorage.getItem(key) || '[]')

beforeEach(() => {
  vi.stubGlobal('localStorage', createStorage({ colorAwesome_version: '1.3.0' }))
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('ColorConverter', () => {
  it('leaves a partially typed contrast color alone', () => {
    const container = mount(new ColorConverter({ initialHex: '#ffffff' }))
    const input = container.querySelector('#contrast-color')

    for (const partial of ['#', '#0', '#00', '#000', '#0000', '#00000', '#000000']) {
      typeInto(input, partial)
      expect(input.value).toBe(partial)
    }
    expect(container.querySelector('#contrast-ratio').textContent).toBe('21.00:1')
  })

  it('keeps the last valid contrast color while typing and restores it on blur', () => {
    const onStateChange = vi.fn()
    const converter = new ColorConverter({ initialContrast: '#112233', onStateChange })
    const container = mount(converter)
    const input = container.querySelector('#contrast-color')

    typeInto(input, '#1')
    expect(onStateChange.mock.lastCall[0].contrast).toBe('#112233')
    expect(converter.buildShareUrl()).toContain('compare=%23112233')

    input.dispatchEvent(new Event('change', { bubbles: true }))
    expect(input.value).toBe('#112233')
  })

  it.each(['#12', '#12345', MARKUP])('refuses to save invalid HEX %s', (value) => {
    const container = mount(new ColorConverter())
    typeInto(container.querySelector('#hex-input'), value)
    container.querySelector('#save-color').click()
    container.querySelector('#save-harmony').click()

    expect(readStored('savedColors')).toEqual([])
    expect(readStored('savedPalettes')).toEqual([])
  })

  it('does not render an invalid HEX value as harmony markup', () => {
    const container = mount(new ColorConverter())
    typeInto(container.querySelector('#hex-input'), MARKUP)
    const select = container.querySelector('#harmony-type')
    select.value = 'triadic'
    select.dispatchEvent(new Event('change', { bubbles: true }))

    expect(container.querySelector('img')).toBeNull()
  })

  it('still saves valid colors', () => {
    const container = mount(new ColorConverter())
    typeInto(container.querySelector('#hex-input'), '#FF8800')
    container.querySelector('#save-color').click()

    expect(readStored('savedColors').map((color) => color.hex)).toEqual(['#ff8800'])
  })
})

describe('ColorCollection', () => {
  it('renders stored and imported text as text, not markup', () => {
    localStorage.setItem('savedColors', JSON.stringify([
      { id: MARKUP, hex: '#ff0000', tags: [MARKUP] },
      { id: 2, hex: MARKUP, tags: [] }
    ]))
    localStorage.setItem('savedPalettes', JSON.stringify([
      { id: MARKUP, name: MARKUP, colors: [{ hex: MARKUP }] }
    ]))
    const collection = new ColorCollection()
    const container = mount(collection)

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.tag-chip').textContent).toBe(MARKUP)
    expect(container.querySelector('#tag-filter').options[1].value).toBe(MARKUP)

    container.querySelector('.view-toggle[data-view="palettes"]').click()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.palette-item h3').textContent).toBe(MARKUP)
  })

  it('still matches items whose id needs escaping', () => {
    localStorage.setItem('savedColors', JSON.stringify([{ id: MARKUP, hex: '#ff0000' }]))
    const container = mount(new ColorCollection())
    container.querySelector('.toggle-favorite-btn').click()

    expect(readStored('savedColors')[0].isFavorite).toBe(true)
  })
})

describe('ImageColorPicker', () => {
  // 100x100 image in which every pixel encodes its own coordinates.
  function createLoadedPicker(zoomLevel) {
    const picker = new ImageColorPicker()
    const container = mount(picker)
    const canvas = container.querySelector('#image-canvas')
    canvas.width = 100
    canvas.height = 100
    canvas.getBoundingClientRect = () => ({
      left: 10, top: 20, width: 100 * zoomLevel, height: 100 * zoomLevel
    })
    const data = new Uint8ClampedArray(100 * 100 * 4)
    for (let i = 0; i < 100 * 100; i += 1) {
      data.set([i % 100, Math.floor(i / 100), 0, 255], i * 4)
    }
    Object.assign(picker, { canvas, ctx: {}, imageData: { data, width: 100, height: 100 }, zoomLevel })
    return { picker, container, canvas }
  }

  it.each([0.5, 1, 1.44, 5])('picks and previews the pixel under the cursor at zoom %s', (zoom) => {
    const { picker, container, canvas } = createLoadedPicker(zoom)
    const position = { clientX: 10 + 60.5 * zoom, clientY: 20 + 30.5 * zoom, bubbles: true }

    vi.stubGlobal('gtag', vi.fn())
    canvas.dispatchEvent(new MouseEvent('mousemove', position))
    picker.pickColorFromCanvas({ clientX: -1, clientY: -1 })
    expect(window.gtag).not.toHaveBeenCalled()
    canvas.dispatchEvent(new MouseEvent('click', position))

    expect(window.gtag).toHaveBeenCalledExactlyOnceWith('event', 'color_pick', expect.objectContaining({ method: 'pixel' }))
    expect(picker.extractedColors.map((color) => color.position)).toEqual([{ x: 60, y: 30 }])
    expect(container.querySelector('#live-color-hex').textContent).toBe('#3c1e00')
  })
})

describe('KeyboardShortcuts', () => {
  let app
  let shortcuts
  let onKeydown

  beforeEach(() => {
    app = { switchView: vi.fn() }
    const addListener = vi.spyOn(document, 'addEventListener')
    shortcuts = new KeyboardShortcuts(app)
    onKeydown = addListener.mock.calls.filter(([type]) => type === 'keydown' || type === 'paste')
    addListener.mockRestore()
  })

  afterEach(() => {
    onKeydown.forEach(([type, listener]) => document.removeEventListener(type, listener))
  })

  it('leaves copy and paste to the browser inside text fields', () => {
    document.body.innerHTML = '<input id="url-input"><textarea></textarea>'
    for (const field of document.querySelectorAll('input, textarea')) {
      expect(press(field, 'v', { ctrlKey: true }).defaultPrevented).toBe(false)
      expect(press(field, 'c', { ctrlKey: true }).defaultPrevented).toBe(false)
    }
  })

  it('leaves copy to the browser when page text is selected', () => {
    document.body.innerHTML = '<h2>Color Converter</h2><div class="color-preview" style="background-color: red"></div>'
    const copy = vi.spyOn(shortcuts, 'copyCurrentColor').mockImplementation(() => {})

    window.getSelection().selectAllChildren(document.querySelector('h2'))
    expect(press(document.body, 'c', { ctrlKey: true }).defaultPrevented).toBe(false)
    expect(copy).not.toHaveBeenCalled()

    window.getSelection().removeAllRanges()
    expect(press(document.body, 'c', { ctrlKey: true }).defaultPrevented).toBe(true)
    expect(copy).toHaveBeenCalledTimes(1)
  })

  it('converts a CSS color pasted into the HEX field', () => {
    document.body.innerHTML = '<input id="hex-input" value="#3b82f6">'
    const input = document.querySelector('#hex-input')
    const paste = (text) => {
      const event = new Event('paste', { bubbles: true, cancelable: true })
      event.clipboardData = { getData: () => text }
      input.dispatchEvent(event)
      return event
    }

    expect(paste('rgb(255, 0, 0)').defaultPrevented).toBe(true)
    expect(input.value).toBe('#ff0000')
    expect(paste('82f6').defaultPrevented).toBe(false)
  })

  it('closes dialogs on Escape without removing page buttons', () => {
    document.body.innerHTML = `
      <button id="extract-palette"></button><button id="save-palette"></button>
      <button id="import-shared-palette"></button><button id="dismiss-shared-palette"></button>
      <div id="analysis-modal"></div>
    `
    shortcuts.showCommandPalette()
    shortcuts.showShortcutsHelp()
    press(document.body, 'Escape')

    expect(document.querySelectorAll('#command-palette, #shortcuts-help, #analysis-modal')).toHaveLength(0)
    expect(document.querySelectorAll('button')).toHaveLength(4)
  })

  it('filters commands as the user types and runs the match on Enter', () => {
    shortcuts.showCommandPalette()
    const input = document.querySelector('#command-palette input')
    const actions = () => [...document.querySelectorAll('.command-item')].map((item) => item.dataset.action)

    expect(document.activeElement).toBe(input)
    expect(actions()).toEqual(['converter', 'image-picker', 'collection', 'tools'])

    typeInto(input, 'no such command')
    press(input, 'Enter')
    expect(actions()).toEqual([])
    expect(app.switchView).not.toHaveBeenCalled()

    typeInto(input, 'IMAGE')
    expect(actions()).toEqual(['image-picker'])
    press(input, 'Enter')
    expect(app.switchView).toHaveBeenCalledWith('image-picker')
    expect(document.querySelector('#command-palette')).toBeNull()
  })

  it('moves through commands with the arrow keys', () => {
    shortcuts.showCommandPalette()
    const input = document.querySelector('#command-palette input')
    press(input, 'ArrowDown')
    press(input, 'ArrowDown')
    press(input, 'ArrowUp')
    press(input, 'Enter')

    expect(app.switchView).toHaveBeenCalledWith('image-picker')
  })
})
