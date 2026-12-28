/**
 * Saving, naming, finding and organizing colors, run against the real
 * components from src/.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ColorCollection } from '../../src/components/ColorCollection.js'
import { ColorConverter } from '../../src/components/ColorConverter.js'
import { ImageColorPicker } from '../../src/components/ImageColorPicker.js'
import { colorFamily, colorStore, normalizeHex, paletteStore } from '../../src/utils/colorStore.js'

const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString()
const COLORS = [
  { id: 1, hex: '#ff0000', name: 'Tomato', tags: ['brand', 'warm'], createdAt: day(1), usageCount: 1 },
  { id: 2, hex: '#3b82f6', name: '', tags: ['brand'], createdAt: day(2), usageCount: 9, isFavorite: true },
  { id: 3, hex: '#1e3a8a', name: 'Night sky', tags: [], createdAt: day(3) },
  { id: 4, hex: '#808080', name: '', tags: [], createdAt: day(4) }
]

let container

// Like the app, shows one view at a time
function mount(component) {
  document.body.innerHTML = ''
  container = document.createElement('div')
  document.body.appendChild(container)
  component.render(container)
  return component
}

function openCollection(colors = COLORS, options = {}) {
  localStorage.setItem('savedColors', JSON.stringify(colors))
  return mount(new ColorCollection(options))
}

const $ = (selector) => document.querySelector(selector)
const stored = (key = 'savedColors') => JSON.parse(localStorage.getItem(key) || '[]')
const shown = () => [...container.querySelectorAll('.color-item')].map((item) => item.dataset.color)
const act = (action, id) => container.querySelector(`[data-action="${action}"][data-id="${id}"]`).click()
const toastAction = () => [...document.querySelectorAll('.toast-action')].at(-1)

function type(input, value) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function choose(selector, value) {
  $(selector).value = value
  $(selector).dispatchEvent(new Event('change', { bubbles: true }))
}

function submitDialog(values) {
  const { elements } = $('#edit-dialog form')
  for (const [name, value] of Object.entries(values)) elements.namedItem(name).value = value
  $('#edit-dialog form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}

beforeEach(() => {
  const data = new Map([['colorAwesome_version', '1.3.0']])
  vi.stubGlobal('localStorage', {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key)
  })
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: vi.fn(() => Promise.resolve()) }
  })
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('color store', () => {
  it('normalizes HEX values and names color families', () => {
    expect(['#ABC', 'ff8800', ' #FF8800 ', '#12345', 'red', null].map(normalizeHex))
      .toEqual(['#aabbcc', '#ff8800', '#ff8800', null, null, null])
    expect(['#ff0000', '#8b4513', '#ffd700', '#008000', '#3b82f6', '#800080', '#ff69b4', '#808080', '#000000', '#ffffff'].map(colorFamily))
      .toEqual(['red', 'brown', 'yellow', 'green', 'blue', 'purple', 'pink', 'gray', 'black', 'white'])
  })

  it('saves a color once', () => {
    colorStore.add('#ABC')
    colorStore.add('#aabbcc')
    expect(stored().map((color) => color.hex)).toEqual(['#aabbcc'])
    expect(colorStore.add('nope')).toBeNull()
  })

  it('puts removed items back where they were', () => {
    localStorage.setItem('savedColors', JSON.stringify(COLORS))
    const removed = colorStore.remove([1, 3])
    expect(stored().map(({ id }) => id)).toEqual([2, 4])
    colorStore.restore(removed)
    colorStore.restore(removed)
    expect(stored().map(({ id }) => id)).toEqual([1, 2, 3, 4])
  })

  it('gives items from early versions a stable id and skips broken entries', () => {
    localStorage.setItem('savedColors', JSON.stringify([{ hex: '#ff0000' }, null, { tags: [] }, 'x']))
    const [first] = colorStore.load()
    expect(first.id).toBeTruthy()
    expect(colorStore.load()).toEqual([first])
  })

  it('keeps the saved date when old data is migrated', () => {
    localStorage.removeItem('colorAwesome_version')
    openCollection()
    expect(stored().map(({ createdAt }) => createdAt)).toEqual(COLORS.map(({ createdAt }) => createdAt))
  })

  it('keeps changes made in another tab', () => {
    openCollection()
    localStorage.setItem('savedColors', JSON.stringify([...COLORS, { id: 5, hex: '#00ff00', tags: [] }]))
    act('favorite', 1)
    expect(stored()).toHaveLength(5)
    expect(shown()).toContain('#00ff00')
  })
})

describe('collection page', () => {
  it.each([
    ['tomato', ['#ff0000']],
    ['brand', ['#3b82f6', '#ff0000']],
    ['blue', ['#1e3a8a', '#3b82f6']],
    ['blue brand', ['#3b82f6']],
    ['#f00', ['#ff0000']],
    ['3B82', ['#3b82f6']]
  ])('finds colors by "%s"', (query, expected) => {
    openCollection()
    type($('#search-input'), query)
    expect(shown()).toEqual(expected)
  })

  it('sorts, and remembers the choice', () => {
    openCollection()
    const orders = Object.fromEntries(['newest', 'oldest', 'name', 'hue', 'most-used'].map((sort) => {
      choose('#sort-options', sort)
      return [sort, [...container.querySelectorAll('.color-item')].map((item) => Number(item.dataset.id))]
    }))
    expect(orders).toEqual({
      newest: [4, 3, 2, 1],
      oldest: [1, 2, 3, 4],
      name: [3, 1, 2, 4],
      hue: [1, 2, 3, 4],
      'most-used': [2, 1, 3, 4]
    })

    openCollection()
    expect(container.querySelector('#sort-options').value).toBe('most-used')
  })

  it('edits name, tags and favorite in one dialog', () => {
    openCollection()
    act('edit', 4)
    submitDialog({ name: '  Stone ', tags: 'neutral, neutral, ui ,' })

    expect(stored()[3]).toMatchObject({ name: 'Stone', tags: ['neutral', 'ui'], isFavorite: false })
    expect($('#edit-dialog')).toBeNull()
    expect(container.querySelector('[data-id="4"] .color-name').textContent).toBe('Stone')
    expect([...$('#tag-filter').options].map((option) => option.value)).toContain('neutral')
    expect(document.activeElement.dataset).toMatchObject({ action: 'edit', id: '4' })
  })

  it('does not run page shortcuts from the dialog and closes it on Escape', () => {
    openCollection()
    const onKey = vi.fn()
    document.addEventListener('keydown', onKey)
    act('edit', 1)
    for (const key of ['1', 'Escape']) {
      $('#edit-dialog').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    }
    document.removeEventListener('keydown', onKey)
    expect(onKey).not.toHaveBeenCalled()
    expect($('#edit-dialog')).toBeNull()
    expect(stored()[0].name).toBe('Tomato')
  })

  it('deletes without asking and can undo', () => {
    openCollection()
    act('delete', 3)
    expect(shown()).not.toContain('#1e3a8a')
    toastAction().click()
    expect(stored().map(({ id }) => id)).toEqual([1, 2, 3, 4])
    expect(shown()).toContain('#1e3a8a')
  })

  it('asks before clearing everything, and can still undo', () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    openCollection()
    $('#clear-all').click()
    expect(stored()).toHaveLength(4)

    confirm.mockReturnValue(true)
    $('#clear-all').click()
    expect(stored()).toEqual([])
    expect(container.querySelector('.view-toggle').textContent).toContain('(0)')
    toastAction().click()
    expect(shown()).toHaveLength(4)
  })

  it('adds a typed HEX color and rejects anything else', () => {
    openCollection([])
    const add = (value) => {
      $('#quick-add input').value = value
      $('#quick-add').dispatchEvent(new Event('submit', { cancelable: true }))
    }
    add('F80')
    add('#ff8800')
    add('orange')
    expect(shown()).toEqual(['#ff8800'])
  })

  it('does not count a rejected clipboard write as a copy or a use', async () => {
    openCollection()
    vi.stubGlobal('gtag', vi.fn())
    navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'))
    act('copy', 1)
    await vi.waitFor(() => expect(window.gtag).toHaveBeenCalledTimes(1))
    expect(window.gtag.mock.calls[0][1]).toBe('copy_failed')
    expect(stored()[0].usageCount).toBe(1)
    expect($('.toast-item').textContent).toContain('Could not copy')
  })

  it('counts new items and actual favorite changes only after storage succeeds', () => {
    vi.stubGlobal('gtag', vi.fn())
    const color = colorStore.add('#123456')
    colorStore.add('#123456')
    colorStore.add('invalid')
    colorStore.patch([color.id], { isFavorite: true })
    colorStore.patch([color.id], { isFavorite: true })
    colorStore.patch([color.id], { isFavorite: false })
    paletteStore.add('Private', ['#123456'])
    localStorage.setItem = () => { throw new Error('full') }
    expect(() => colorStore.add('#abcdef')).toThrow('full')
    expect(window.gtag.mock.calls.map(([, event, data]) => [event, data.method])).toEqual([
      ['collection_save', 'color'], ['favorite_add', 'color'], ['favorite_remove', 'color'],
      ['collection_save', 'palette']
    ])
  })

  it('counts export starts only after handing the file to the browser', () => {
    const collection = openCollection([])
    vi.stubGlobal('gtag', vi.fn())
    collection.downloadTextFile = vi.fn()
    choose('#export-format', 'css')
    collection.exportData()
    expect(window.gtag).not.toHaveBeenCalled()
    colorStore.add('#123456')
    window.gtag.mockClear()
    for (const format of ['css', 'gpl', 'json']) {
      choose('#export-format', format)
      collection.exportData()
    }
    expect(window.gtag.mock.calls.map(([, event, data]) => [event, data.method])).toEqual(
      ['css', 'gpl', 'json'].map((method) => ['collection_export_start', method])
    )
    collection.downloadTextFile.mockImplementation(() => { throw new Error('blocked') })
    expect(() => collection.exportData()).toThrow('blocked')
    expect(window.gtag).toHaveBeenCalledTimes(3)
  })

  it('counts copying as use without reordering the list', async () => {
    openCollection()
    choose('#sort-options', 'most-used')
    const before = shown()
    for (let i = 0; i < 12; i += 1) act('copy', 4)
    await vi.waitFor(() => expect(stored()[3].usageCount).toBe(12))
    expect(shown()).toEqual(before)
    expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith('#808080')
  })

  it('organizes from the order on screen and keeps "My Order" afterwards', () => {
    openCollection()
    $('#toggle-drag-mode').click()
    expect(shown()).toEqual(['#808080', '#1e3a8a', '#3b82f6', '#ff0000'])

    act('move-forward', 4)
    act('move-back', 1)
    expect(shown()).toEqual(['#1e3a8a', '#808080', '#ff0000', '#3b82f6'])

    choose('#sort-options', 'oldest')
    $('#toggle-drag-mode').click()
    expect(shown()).toEqual(['#1e3a8a', '#808080', '#ff0000', '#3b82f6'])
  })

  it('turns selected colors into a palette', () => {
    openCollection()
    $('#toggle-select-mode').click()
    act('toggle-selection', 1)
    act('toggle-selection', 2)
    act('toggle-selection', 3)
    act('toggle-selection', 2)
    expect($('#selection-count').textContent).toBe('2 selected')

    $('[data-bulk="palette"]').click()
    submitDialog({ name: 'Evening', tags: 'web' })
    expect(stored('savedPalettes')).toMatchObject([
      { name: 'Evening', tags: ['web'], colors: [{ hex: '#1e3a8a' }, { hex: '#ff0000' }] }
    ])

    toastAction().click()
    expect(container.querySelector('.palette-item h3').textContent).toBe('Evening')
  })

  it('tags, favorites and deletes selected colors together', () => {
    openCollection()
    type($('#search-input'), 'blue')
    $('#toggle-select-mode').click()
    $('[data-bulk="all"]').click()

    $('[data-bulk="tag"]').click()
    submitDialog({ tags: 'cool' })
    $('[data-bulk="favorite"]').click()
    expect(stored().map(({ tags, isFavorite }) => [tags, Boolean(isFavorite)])).toEqual([
      [['brand', 'warm'], false], [['brand', 'cool'], true], [['cool'], true], [[], false]
    ])

    $('[data-bulk="delete"]').click()
    expect(stored().map(({ id }) => id)).toEqual([1, 4])
    expect($('#selection-count').textContent).not.toContain('selected')
    toastAction().click()
    expect(stored().map(({ id }) => id)).toEqual([1, 2, 3, 4])
  })

  it('edits palettes and saves single colors from them', () => {
    localStorage.setItem('savedPalettes', JSON.stringify([
      { id: 7, name: 'Old', colors: [{ hex: '#ff0000' }, { hex: '#00ff00' }], timestamp: day(1) }
    ]))
    openCollection([])
    container.querySelector('.view-toggle[data-view="palettes"]').click()

    act('edit', 7)
    submitDialog({ name: '', tags: 'print' })
    act('favorite', 7)
    expect(stored('savedPalettes')[0]).toMatchObject({ name: 'Old', tags: ['print'], isFavorite: true })

    container.querySelectorAll('.save-swatch-btn')[1].click()
    expect(stored().map(({ hex }) => hex)).toEqual(['#00ff00'])
    expect([...container.querySelectorAll('.save-swatch-btn')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  })

  it('opens a color in the converter', () => {
    const onOpenColor = vi.fn()
    openCollection(COLORS, { onOpenColor })
    act('edit', 1)
    $('#edit-dialog [data-open]').click()
    expect(onOpenColor).toHaveBeenCalledWith('#ff0000')
    expect($('#edit-dialog')).toBeNull()
  })
})

describe('import and export', () => {
  it('keeps names through JSON and GPL', () => {
    const collection = openCollection()
    const json = JSON.stringify({ colors: stored() })
    const gpl = collection.buildGplContent(collection.getExportColors())

    for (const [file, content] of [['a.json', json], ['a.gpl', gpl]]) {
      localStorage.setItem('savedColors', '[]')
      collection.mergeImportedData(collection.parseImportFile(file, content))
      expect(colorStore.load().map(({ hex, name }) => [hex, name])).toEqual(COLORS.map(({ hex, name }) => [hex, name]))
    }
  })

  it('uses names for CSS variables when they are unique', () => {
    const collection = openCollection([
      { id: 1, hex: '#ff0000', name: 'Brand Red!' },
      { id: 2, hex: '#00ff00', name: 'brand red' },
      { id: 3, hex: '#0000ff', name: '品牌蓝' },
      { id: 4, hex: '#111111', name: '*/ } body { color: red' }
    ])
    const css = collection.buildCssVariablesContent(collection.getExportColors())
    expect(css.split('\n').slice(2, -1)).toEqual([
      '  --brand-red: #ff0000;',
      '  --color-awesome-2: #00ff00;',
      '  --品牌蓝: #0000ff;',
      '  --body-color-red: #111111;'
    ])
  })

  it('does not reuse the id of a different color', () => {
    const collection = openCollection()
    const added = collection.mergeImportedData(collection.parseImportFile('a.json', JSON.stringify([
      { id: 1, hex: '#00ff00' }, { id: 9, hex: '#ff0000' }
    ])))
    expect(added).toEqual({ colors: 1, palettes: 0 })
    expect(new Set(stored().map(({ id }) => String(id))).size).toBe(5)
  })

  it('imports a shared palette once', () => {
    openCollection([], { sharedPalette: { name: 'Shared', hexes: ['#ff0000', '#00ff00'] } })
    $('#import-shared-palette').click()
    expect($('#shared-palette-banner')).toBeNull()
    expect(shown()).toHaveLength(2)

    openCollection(stored(), { sharedPalette: { name: 'Again', hexes: ['#ff0000', '#00ff00'] } })
    container.querySelector('#import-shared-palette').click()
    expect(paletteStore.load()).toHaveLength(1)
  })
})

describe('saving from other pages', () => {
  it('shows on the converter what is saved, and never saves twice', () => {
    mount(new ColorConverter({ initialHex: '#ff8800' }))
    const button = $('#save-color')
    expect(button.textContent.trim()).toBe('Save Color')

    button.click()
    expect(button.textContent).toContain('Saved')
    toastAction().click()
    submitDialog({ name: 'Orange' })
    button.click()
    expect($('#edit-dialog').querySelector('[name="name"]').value).toBe('Orange')
    expect(stored()).toHaveLength(1)

    type($('#hex-input'), '#00ff00')
    expect(button.textContent.trim()).toBe('Save Color')
  })

  it('saves and removes a harmony color with its heart', () => {
    mount(new ColorConverter({ initialHex: '#ff0000' }))
    const heart = $('.save-swatch-btn[data-hex="#00ffff"]')
    heart.click()
    expect(heart.getAttribute('aria-pressed')).toBe('true')
    expect(stored().map(({ hex }) => hex)).toEqual(['#00ffff'])

    heart.click()
    expect(stored()).toEqual([])
    toastAction().click()
    expect(heart.getAttribute('aria-pressed')).toBe('true')
  })

  it('saves picked colors one by one or as a palette', () => {
    const picker = mount(new ImageColorPicker())
    picker.addExtractedColor('#ff0000', 255, 0, 0)
    picker.addExtractedColor('#00ff00', 0, 255, 0)
    $('.save-swatch-btn[data-hex="#00ff00"]').click()
    $('#save-palette').click()
    toastAction().click()
    submitDialog({ name: 'Garden' })

    expect(stored().map(({ hex }) => hex)).toEqual(['#00ff00'])
    expect(stored('savedPalettes')).toMatchObject([{ name: 'Garden', colors: [{ hex: '#ff0000' }, { hex: '#00ff00' }] }])
  })
})
