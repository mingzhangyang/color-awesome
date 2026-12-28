import { copyText } from '../utils/clipboard.js'
import { track } from '../utils/analytics.js'
import {
  colorFamily, colorStore, createId, hexToHsl, hexToRgb, normalizeHex, paletteStore, savedTags, watchSaved
} from '../utils/colorStore.js'
import { escapeHtml } from '../utils/html.js'
import { showToast } from '../utils/toast.js'
import { openEditDialog } from './EditDialog.js'
import {
  handleSaveButtonClick, openColorEditor, openPaletteEditor, removeWithUndo, renderSaveButton
} from './saveActions.js'

const SORTS = {
  newest: 'Newest First',
  oldest: 'Oldest First',
  name: 'By Name',
  hue: 'By Hue',
  'most-used': 'Most Used',
  custom: 'My Order'
}
const SORT_KEY = 'collectionSort'
const ORDERED_KEY = 'collectionOrdered'
const WEEK = 7 * 24 * 60 * 60 * 1000

const itemHexes = (item) => (item.hex ? [item.hex] : item.colors.map((color) => color.hex))
const savedAt = (item) => Date.parse(item.createdAt || item.timestamp) || 0
const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

// Position on the color wheel, with grays after all hues, from dark to light
function hueRank(item) {
  const hex = itemHexes(item)[0]
  const { h, l } = hexToHsl(hex)
  if (['black', 'gray', 'white'].includes(colorFamily(hex))) return 1000 + l
  return (h >= 345 ? h - 360 : h) + l / 1000
}

const COMPARE = {
  newest: (a, b) => savedAt(b) - savedAt(a),
  oldest: (a, b) => savedAt(a) - savedAt(b),
  // Named items first, then the rest by HEX
  name: (a, b) => (Number(!a.name) - Number(!b.name)) || (a.name || itemHexes(a)[0] || '').localeCompare(b.name || itemHexes(b)[0] || ''),
  hue: (a, b) => hueRank(a) - hueRank(b),
  'most-used': (a, b) => (b.usageCount || 0) - (a.usageCount || 0),
  custom: () => 0
}

export class ColorCollection {
  constructor(options = {}) {
    this.savedColors = []
    this.savedPalettes = []
    this.currentView = 'colors' // 'colors' or 'palettes'
    this.currentVersion = '1.3.0'
    this.currentFilter = 'all'
    this.currentSort = SORTS[localStorage.getItem(SORT_KEY)] ? localStorage.getItem(SORT_KEY) : 'newest'
    this.searchQuery = ''
    this.selectedTag = ''
    this.mode = null // null, 'select' or 'organize'
    this.selectedIds = new Set()
    this.container = null
    this.sharedPalette = options.sharedPalette || null
    this.onOpenColor = options.onOpenColor || null

    // Initialize data migration
    this.migrateDataIfNeeded()
  }

  // Helper method to get elements within this container
  getElement(id) {
    return this.container ? this.container.querySelector(`#${id}`) : null
  }

  parseStoredArray(key) {
    try {
      const value = localStorage.getItem(key)
      const parsed = value ? JSON.parse(value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  migrateDataIfNeeded() {
    const currentVersion = localStorage.getItem('colorAwesome_version') || '1.0.0'
    
    if (this.versionCompare(currentVersion, this.currentVersion) < 0) {
      console.log(`Migrating data from ${currentVersion} to ${this.currentVersion}`)
      this.performDataMigration(currentVersion)
      localStorage.setItem('colorAwesome_version', this.currentVersion)
    }
  }

  versionCompare(a, b) {
    const aParts = a.split('.').map(Number)
    const bParts = b.split('.').map(Number)
    
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const aPart = aParts[i] || 0
      const bPart = bParts[i] || 0
      
      if (aPart > bPart) return 1
      if (aPart < bPart) return -1
    }
    return 0
  }

  performDataMigration(fromVersion) {
    // Migration from 1.0.0 to 1.3.0
    if (this.versionCompare(fromVersion, '1.3.0') < 0) {
      // One shared date, so undated items keep their order
      const now = new Date().toISOString()
      // Add missing properties to existing colors
      const colors = this.parseStoredArray('savedColors')
      const updatedColors = colors.map(color => ({
        ...color,
        tags: color.tags || [],
        isFavorite: color.isFavorite || false,
        createdAt: color.createdAt || color.timestamp || now,
        lastUsed: color.lastUsed || color.timestamp || now
      }))
      
      localStorage.setItem('savedColors', JSON.stringify(updatedColors))
      
      // Add missing properties to existing palettes
      const palettes = this.parseStoredArray('savedPalettes')
      const updatedPalettes = palettes.map(palette => ({
        ...palette,
        tags: palette.tags || [],
        isFavorite: palette.isFavorite || false,
        createdAt: palette.createdAt || palette.timestamp || now,
        lastUsed: palette.lastUsed || palette.timestamp || now
      }))
      
      localStorage.setItem('savedPalettes', JSON.stringify(updatedPalettes))
    }
  }

  render(container) {
    this.container = container

    container.innerHTML = `
      <div class="space-y-6 color-collection">
        <!-- Hero Section -->
        <div class="text-center">
          <h2 class="text-3xl font-bold text-gray-900 mb-4">My Color Collection</h2>
          <p class="text-gray-600 max-w-2xl mx-auto">
            Name, tag and organize the colors you love, and turn them into palettes.
          </p>
        </div>

        ${this.renderSharedPaletteBanner()}

        <!-- View Toggle -->
        <div class="flex justify-center">
          <div class="bg-gray-100 p-1 rounded-lg flex flex-wrap justify-center gap-1">
            <button class="view-toggle min-h-[44px] px-3 sm:px-4 py-2 rounded-md text-sm transition-colors" data-view="colors"></button>
            <button class="view-toggle min-h-[44px] px-3 sm:px-4 py-2 rounded-md text-sm transition-colors" data-view="palettes"></button>
          </div>
        </div>

        <!-- Search and Actions -->
        <div class="card">
          <div class="flex flex-col gap-4">
            <div class="flex flex-col sm:flex-row gap-3">
              <input type="search"
                     id="search-input"
                     class="input-field search-input flex-1"
                     aria-label="Search your collection"
                     placeholder="Search by name, tag, HEX or color, e.g. blue">
              <form id="quick-add" class="flex gap-2">
                <input name="hex"
                       class="input-field font-mono min-w-0 sm:w-32"
                       aria-label="HEX color to add"
                       placeholder="#ff8800"
                       maxlength="7"
                       autocomplete="off"
                       spellcheck="false">
                <button type="submit" class="btn-primary shrink-0">Add Color</button>
              </form>
            </div>

            <div class="flex flex-wrap gap-2">
              <button class="filter-btn min-h-[44px] min-w-[44px]" data-filter="all">All</button>
              <button class="filter-btn min-h-[44px] min-w-[44px]" data-filter="favorites">Favorites</button>
              <button class="filter-btn min-h-[44px] min-w-[44px]" data-filter="recent">Recent</button>
              <span class="basis-full sm:hidden"></span>
              <select id="tag-filter" class="input-field min-w-0 flex-1 sm:flex-none sm:w-auto sm:max-w-[12rem]" aria-label="Filter by tag"></select>
              <select id="sort-options" class="input-field min-w-0 flex-1 sm:flex-none sm:w-auto sm:ml-auto" aria-label="Sort by">
                ${Object.entries(SORTS).map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
              </select>
              <span class="basis-full sm:hidden"></span>
              <button class="btn-secondary mode-btn flex-1 sm:flex-none" id="toggle-select-mode" data-mode="select">Select</button>
              <button class="btn-secondary mode-btn organize-mode-btn flex-1 sm:flex-none" id="toggle-drag-mode" data-mode="organize">Organize</button>
            </div>

            <div class="flex flex-wrap gap-2 items-center border-t pt-4">
              <button class="btn-secondary" id="import-data">Import</button>
              <button class="btn-secondary" id="export-data">Export</button>
              <select id="export-format" class="input-field w-auto" aria-label="Export format">
                <option value="json">JSON</option>
                <option value="gpl">GPL</option>
                <option value="css">CSS Variables</option>
              </select>
              <button class="btn-secondary ml-auto" id="clear-all">Clear All</button>
            </div>
          </div>
        </div>

        <!-- Selection Actions -->
        <div id="selection-bar" class="hidden sticky top-2 z-20 card !p-3 flex-wrap gap-2 items-center">
          <span id="selection-count" class="text-sm font-medium mr-auto px-1" aria-live="polite"></span>
          <button class="btn-sm" data-bulk="all">Select all</button>
          <button class="btn-sm" data-bulk="palette">Create palette</button>
          <button class="btn-sm" data-bulk="tag">Add tags</button>
          <button class="btn-sm" data-bulk="favorite">Favorite</button>
          <button class="btn-sm" data-bulk="copy">Copy</button>
          <button class="btn-sm" data-bulk="delete">Delete</button>
        </div>

        <!-- Content Area -->
        <div id="collection-content"></div>
      </div>
    `

    this.setupEventListeners()
    this.refresh()
    watchSaved(container, () => this.refresh())
  }

  renderSharedPaletteBanner() {
    if (!this.sharedPalette || !Array.isArray(this.sharedPalette.hexes) || this.sharedPalette.hexes.length === 0) {
      return ''
    }

    const safeName = escapeHtml(this.sharedPalette.name || 'Shared Palette')
    const swatches = this.sharedPalette.hexes.slice(0, 12)
    const extraCount = this.sharedPalette.hexes.length - swatches.length

    return `
      <div class="card border border-primary-200 bg-primary-50/40" id="shared-palette-banner">
        <div class="flex flex-col gap-3">
          <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div>
              <p class="text-xs uppercase tracking-wide text-primary-700 font-semibold">Shared Palette Link</p>
              <h3 class="text-lg font-semibold text-gray-900">${safeName}</h3>
              <p class="text-sm text-gray-600">${this.sharedPalette.hexes.length} color${this.sharedPalette.hexes.length === 1 ? '' : 's'} ready to import.</p>
            </div>
            <div class="flex gap-2">
              <button class="btn-primary" id="import-shared-palette">Import Palette</button>
              <button class="btn-secondary" id="dismiss-shared-palette">Dismiss</button>
            </div>
          </div>
          <div class="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-2">
            ${swatches.map((hex) => `
              <div class="h-8 rounded border border-gray-200" style="background-color: ${hex}" title="${hex}"></div>
            `).join('')}
            ${extraCount > 0 ? `<div class="h-8 rounded border border-dashed border-gray-300 text-xs flex items-center justify-center text-gray-600">+${extraCount}</div>` : ''}
          </div>
        </div>
      </div>
    `
  }

  setupEventListeners() {
    this.container.querySelectorAll('.view-toggle').forEach((button) => {
      button.addEventListener('click', () => this.showView(button.dataset.view))
    })

    this.getElement('search-input').addEventListener('input', (e) => {
      this.searchQuery = e.target.value
      this.refresh()
    })

    this.getElement('quick-add').addEventListener('submit', (e) => {
      e.preventDefault()
      this.quickAdd(e.target.elements.namedItem('hex'))
    })

    this.container.querySelectorAll('.filter-btn').forEach((button) => {
      button.addEventListener('click', () => {
        this.currentFilter = button.dataset.filter
        this.refresh()
      })
    })

    this.getElement('tag-filter').addEventListener('change', (e) => {
      this.selectedTag = e.target.value
      this.refresh()
    })

    this.getElement('sort-options').addEventListener('change', (e) => {
      if (this.mode === 'organize') this.mode = null
      this.setSort(e.target.value)
      this.refresh()
    })

    this.container.querySelectorAll('.mode-btn').forEach((button) => {
      button.addEventListener('click', () => {
        this.setMode(this.mode === button.dataset.mode ? null : button.dataset.mode)
      })
    })

    this.getElement('selection-bar').addEventListener('click', (e) => {
      const action = e.target.closest('[data-bulk]')?.dataset.bulk
      if (action) this.runBulkAction(action)
    })

    this.getElement('import-data').addEventListener('click', () => this.importData())
    this.getElement('export-data').addEventListener('click', () => this.exportData())
    this.getElement('clear-all').addEventListener('click', () => this.clearAll())
    this.getElement('import-shared-palette')?.addEventListener('click', () => this.importSharedPalette())
    this.getElement('dismiss-shared-palette')?.addEventListener('click', () => this.dismissSharedPalette())

    const content = this.getElement('collection-content')
    content.addEventListener('click', (e) => {
      if (handleSaveButtonClick(e)) return
      const button = e.target.closest('[data-action]')
      if (button) this.runAction(button)
    })
    this.setupDragAndDrop(content)
  }

  showView(view) {
    this.currentView = view
    this.mode = null
    this.selectedIds.clear()
    this.refresh()
  }

  setSort(sort) {
    this.currentSort = sort
    localStorage.setItem(SORT_KEY, sort)
  }

  setMode(mode) {
    this.mode = mode
    this.selectedIds.clear()

    if (mode === 'organize' && this.currentSort !== 'custom') {
      // The first time, start from the order on screen instead of an arbitrary one
      if (!localStorage.getItem(ORDERED_KEY)) {
        const compare = COMPARE[this.currentSort]
        colorStore.update((colors) => colors.sort(compare), { silent: true })
      }
      this.setSort('custom')
    }
    this.refresh()
  }

  /** Brings the whole page in line with storage and the current filters. */
  refresh() {
    this.savedColors = colorStore.load()
    this.savedPalettes = paletteStore.load()

    const tags = savedTags()
    if (!tags.includes(this.selectedTag)) this.selectedTag = ''
    this.getElement('tag-filter').innerHTML = `
      <option value="">Filter by tag...</option>
      ${tags.map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`).join('')}
    `
    this.getElement('tag-filter').value = this.selectedTag
    this.getElement('sort-options').value = this.currentSort

    const labels = {
      colors: `Individual Colors (${this.savedColors.length})`,
      palettes: `Color Palettes (${this.savedPalettes.length})`
    }
    this.container.querySelectorAll('.view-toggle').forEach((button) => {
      const isActive = button.dataset.view === this.currentView
      button.textContent = labels[button.dataset.view]
      button.classList.toggle('bg-white', isActive)
      button.classList.toggle('shadow-sm', isActive)
      button.setAttribute('aria-pressed', String(isActive))
    })
    this.container.querySelectorAll('.filter-btn').forEach((button) => {
      const isActive = button.dataset.filter === this.currentFilter
      button.classList.toggle('active', isActive)
      button.setAttribute('aria-pressed', String(isActive))
    })
    this.container.querySelectorAll('.mode-btn').forEach((button) => {
      const isActive = button.dataset.mode === this.mode
      button.classList.toggle('hidden', this.currentView !== 'colors')
      button.classList.toggle('ring-2', isActive)
      button.classList.toggle('ring-primary-500', isActive)
      button.setAttribute('aria-pressed', String(isActive))
      button.textContent = isActive ? 'Done' : { select: 'Select', organize: 'Organize' }[button.dataset.mode]
    })

    this.renderContent()
    this.updateSelectionBar()
  }

  renderContent() {
    const content = this.getElement('collection-content')
    const active = /** @type {HTMLElement} */ (document.activeElement)
    const focused = content.contains(active) ? active : null
    const focusedHeart = [...content.querySelectorAll('.save-swatch-btn')].indexOf(focused)
    const isColors = this.currentView === 'colors'
    const all = isColors ? this.savedColors : this.savedPalettes
    const items = this.getVisibleItems(all)

    if (all.length === 0) {
      content.innerHTML = isColors
        ? this.renderEmptyState('🎨', 'No colors saved yet', 'Add a HEX color above, or save colors from the converter or image picker.', 'converter', 'Start Converting Colors')
        : this.renderEmptyState('🎭', 'No palettes saved yet', 'Select colors in Individual Colors and choose “Create palette”, or extract a palette from an image.', 'image-picker', 'Pick Colors from Images')
    } else if (items.length === 0) {
      content.innerHTML = `
        <div class="text-center py-12">
          <p class="text-gray-600">No ${isColors ? 'colors' : 'palettes'} match your current filters.</p>
          <button class="btn-secondary mt-2" data-action="clear-filters">Clear Filters</button>
        </div>
      `
    } else if (isColors) {
      content.innerHTML = `
        ${this.mode === 'organize' ? '<p class="text-sm text-gray-600 mb-3">Drag colors, or use the arrows, to put them in your own order.</p>' : ''}
        <div class="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-4" id="colors-grid">
          ${items.map((color) => this.renderColor(color)).join('')}
        </div>
      `
    } else {
      const savedHexes = colorStore.savedHexes()
      content.innerHTML = `
        <div class="space-y-6" id="palettes-grid">
          ${items.map((palette) => this.renderPalette(palette, savedHexes)).join('')}
        </div>
      `
    }

    // Rendering replaced the button that was just used; keep keyboard focus on it
    if (focusedHeart !== -1) {
      content.querySelectorAll('.save-swatch-btn')[focusedHeart]?.focus({ preventScroll: true })
    } else if (focused?.dataset.action) {
      this.focusAction(focused.dataset.action, focused.dataset.id)
    }
  }

  focusAction(action, id) {
    const buttons = this.container.querySelectorAll(`#collection-content [data-action="${action}"]`)
    ;[...buttons].find((button) => button.dataset.id === String(id))?.focus({ preventScroll: true })
  }

  renderEmptyState(icon, title, text, view, buttonLabel) {
    return `
      <div class="text-center py-12 max-w-md mx-auto" id="empty-state">
        <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <span class="text-2xl">${icon}</span>
        </div>
        <h3 class="text-lg font-semibold text-gray-900 mb-2">${title}</h3>
        <p class="text-gray-600 mb-4">${text}</p>
        <button class="btn-primary" data-action="go-to" data-target="${view}">${buttonLabel}</button>
      </div>
    `
  }

  getVisibleItems(items) {
    const words = this.searchQuery.toLowerCase().split(/\s+/).filter(Boolean)
    const visible = items.filter((item) => {
      if (this.currentFilter === 'favorites' && !item.isFavorite) return false
      if (this.currentFilter === 'recent' && savedAt(item) < Date.now() - WEEK) return false
      if (this.selectedTag && !item.tags.includes(this.selectedTag)) return false
      return this.matchesSearch(item, words)
    })
    return visible.sort(COMPARE[this.currentSort])
  }

  // Every word has to appear in the name, a tag, a HEX value or a color word like "blue"
  matchesSearch(item, words) {
    if (words.length === 0) return true
    const hexes = itemHexes(item)
    const text = [item.name, ...item.tags, ...hexes, ...hexes.map(colorFamily)].join('\n').toLowerCase()
    return words.every((word) => text.includes(word) || text.includes(normalizeHex(word) || word))
  }

  renderActionButton(action, id, icon, label, extra = '') {
    return `<button class="h-11 min-w-[44px] sm:h-9 sm:min-w-[36px] rounded flex items-center justify-center text-sm hover:bg-gray-100 disabled:opacity-30 ${extra}" data-action="${action}" data-id="${escapeHtml(id)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon}</button>`
  }

  renderFavoriteButton(item, extra = '') {
    const label = `${item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}: ${item.name || item.hex}`
    return `
      <button class="toggle-favorite-btn w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center text-sm ${item.isFavorite ? 'text-yellow-500' : 'text-gray-500'} ${extra}"
              data-action="favorite" data-id="${escapeHtml(item.id)}" aria-pressed="${Boolean(item.isFavorite)}"
              title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><span class="w-7 h-7 rounded-full bg-white/90 hover:bg-white flex items-center justify-center">${item.isFavorite ? '⭐' : '☆'}</span></button>
    `
  }

  renderTags(item, limit) {
    if (item.tags.length === 0) return ''
    return `
      <div class="tag-list flex flex-wrap gap-1 mt-1">
        ${item.tags.slice(0, limit).map((tag) => `
          <button class="tag-chip max-w-full truncate bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs px-1.5 py-0.5 rounded" data-action="filter-tag" data-tag="${escapeHtml(tag)}" title="Show everything tagged ${escapeHtml(tag)}">${escapeHtml(tag)}</button>
        `).join('')}
        ${item.tags.length > limit ? `<span class="text-xs text-gray-500">+${item.tags.length - limit}</span>` : ''}
      </div>
    `
  }

  renderColor(color) {
    const hex = escapeHtml(color.hex)
    const id = escapeHtml(color.id)
    const label = color.name || color.hex
    const isSelecting = this.mode === 'select'
    const isOrganizing = this.mode === 'organize'
    const isSelected = this.selectedIds.has(String(color.id))
    const swatchLabel = isSelecting ? `Select ${label}` : `Copy ${color.hex}`

    return `
      <div class="color-item relative min-w-0 rounded-lg ${isSelected ? 'ring-4 ring-primary-500 ring-offset-2' : ''} ${isOrganizing ? 'draggable cursor-move' : ''}"
           role="group" aria-label="${escapeHtml(label)}" data-color="${hex}" data-id="${id}" ${isOrganizing ? 'draggable="true"' : ''}>
        ${isSelecting ? `
          <span class="absolute top-1 right-1 z-10 w-7 h-7 rounded-full border border-gray-300 flex items-center justify-center text-sm pointer-events-none ${isSelected ? 'bg-primary-500 text-white' : 'bg-white/90'}" aria-hidden="true">${isSelected ? '✓' : ''}</span>
        ` : this.renderFavoriteButton(color, 'absolute top-0 right-0 z-10')}

        <!-- Inert while organizing: Firefox cannot start a drag from a button -->
        <button class="h-24 w-full rounded-lg border-2 border-gray-200 hover:border-gray-400 transition-colors color-swatch-btn ${isOrganizing ? 'pointer-events-none' : ''}"
                style="background-color: ${hex}" ${isOrganizing ? 'tabindex="-1"' : ''} ${isSelecting ? `aria-pressed="${isSelected}"` : ''}
                data-action="${isSelecting ? 'toggle-selection' : 'copy'}" data-id="${id}" data-hex="${hex}"
                title="${escapeHtml(swatchLabel)}" aria-label="${escapeHtml(swatchLabel)}"></button>

        <div class="px-1 mt-1">
          ${color.name ? `<div class="color-name text-sm font-medium text-gray-900 truncate" title="${escapeHtml(color.name)}">${escapeHtml(color.name)}</div>` : ''}
          <div class="text-xs font-mono text-gray-600 truncate">${hex}</div>
          ${isSelecting || isOrganizing ? '' : this.renderTags(color, 2)}
        </div>

        ${isSelecting ? '' : `
          <div class="flex justify-between mt-1">
            ${isOrganizing ? `
              ${this.renderActionButton('move-back', color.id, '◀', `Move ${label} back`)}
              ${this.renderActionButton('move-forward', color.id, '▶', `Move ${label} forward`)}
            ` : `
              ${this.renderActionButton('copy', color.id, '📋', `Copy ${color.hex}`)}
              ${this.renderActionButton('edit', color.id, '✏️', `Edit ${label}`, 'edit-color-btn')}
              ${this.renderActionButton('delete', color.id, '🗑️', `Delete ${label}`, 'delete-color-btn')}
            `}
          </div>
        `}
      </div>
    `
  }

  renderPalette(palette, savedHexes) {
    return `
      <div class="card palette-item" data-id="${escapeHtml(palette.id)}">
        <div class="flex flex-wrap justify-between items-start gap-2 mb-4">
          <div class="min-w-0">
            <h3 class="font-semibold text-lg break-words">${escapeHtml(palette.name)}</h3>
            <p class="text-sm text-gray-600">${plural(palette.colors.length, 'color')}${savedAt(palette) ? ` • ${new Date(savedAt(palette)).toLocaleDateString()}` : ''}</p>
            ${this.renderTags(palette, 6)}
          </div>
          <div class="flex items-center -mx-2 sm:mx-0">
            ${this.renderFavoriteButton(palette)}
            ${this.renderActionButton('edit', palette.id, '✏️', `Edit ${palette.name}`, 'edit-palette-btn')}
            ${this.renderActionButton('share', palette.id, '🔗', `Copy link to ${palette.name}`, 'share-palette-btn')}
            ${this.renderActionButton('copy', palette.id, '📋', `Copy all colors of ${palette.name}`, 'copy-palette-btn')}
            ${this.renderActionButton('delete', palette.id, '🗑️', `Delete ${palette.name}`, 'delete-palette-btn')}
          </div>
        </div>

        <div class="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2">
          ${palette.colors.map((color) => `
            <div class="min-w-0">
              <button class="h-16 w-full rounded border-2 border-gray-200 hover:border-gray-400 transition-colors palette-color-tile"
                      style="background-color: ${escapeHtml(color.hex)}"
                      title="Copy ${escapeHtml(color.hex)}" aria-label="Copy ${escapeHtml(color.hex)}"
                      data-action="copy-hex" data-hex="${escapeHtml(color.hex)}"></button>
              <div class="flex flex-wrap items-center justify-center gap-x-1.5 text-xs font-mono text-gray-600">
                ${escapeHtml(color.hex)}${renderSaveButton(color.hex, savedHexes)}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `
  }

  runAction(button) {
    const { action, id, hex, tag, target } = button.dataset
    const isColors = this.currentView === 'colors'
    const store = isColors ? colorStore : paletteStore
    const item = (isColors ? this.savedColors : this.savedPalettes).find((entry) => String(entry.id) === id)

    switch (action) {
      case 'go-to':
        /** @type {HTMLElement} */ (document.querySelector(`nav [data-view="${target}"]`))?.click()
        return
      case 'clear-filters':
        this.searchQuery = ''
        this.getElement('search-input').value = ''
        this.currentFilter = 'all'
        this.selectedTag = ''
        this.refresh()
        return
      case 'filter-tag':
        this.selectedTag = tag
        this.refresh()
        return
      case 'copy-hex':
        copyText(hex, `Copied ${hex}`, 'hex')
        return
    }

    if (!item) return
    switch (action) {
      case 'copy':
        copyText(itemHexes(item).join(', '), isColors ? `Copied ${item.hex}` : 'Palette copied!', isColors ? 'hex' : 'palette')
          .then((copied) => { if (copied) store.recordUse(id) })
        break
      case 'favorite':
        store.patch([id], { isFavorite: !item.isFavorite })
        break
      case 'edit':
        this.editItem(item)
        break
      case 'share':
        this.sharePalette(item)
        break
      case 'delete':
        removeWithUndo(store, [id], `Deleted ${item.name || item.hex}`)
        break
      case 'toggle-selection':
        if (!this.selectedIds.delete(id)) this.selectedIds.add(id)
        this.refresh()
        break
      case 'move-back':
      case 'move-forward': {
        const visible = this.getVisibleItems(this.savedColors)
        const neighbor = visible[visible.indexOf(item) + (action === 'move-back' ? -1 : 1)]
        if (neighbor) this.moveColor(id, neighbor.id)
        break
      }
    }
  }

  editItem(item) {
    const onClose = () => this.focusAction('edit', item.id)
    if (item.hex) {
      openColorEditor(item, { onClose, onOpenColor: this.onOpenColor })
    } else {
      openPaletteEditor(item, { onClose })
    }
  }

  quickAdd(input) {
    const hex = normalizeHex(input.value)
    if (!hex) {
      showToast('Enter a HEX color such as #ff8800', { type: 'error' })
      input.focus()
      return
    }

    const existing = colorStore.find(hex)
    const color = existing || colorStore.add(hex)
    input.value = ''
    showToast(existing ? `${hex} is already in your collection` : `Added ${hex}`, {
      type: existing ? 'neutral' : 'success',
      actionLabel: existing ? 'Edit' : 'Add name',
      onAction: () => this.editItem(colorStore.find(hex) || color)
    })
  }

  updateSelectionBar() {
    const known = new Set(this.savedColors.map((color) => String(color.id)))
    this.selectedIds.forEach((id) => known.has(id) || this.selectedIds.delete(id))

    const bar = this.getElement('selection-bar')
    bar.classList.toggle('hidden', this.mode !== 'select')
    bar.classList.toggle('flex', this.mode === 'select')
    this.getElement('selection-count').textContent = this.selectedIds.size === 0
      ? 'Tap colors to select them'
      : `${this.selectedIds.size} selected`
    bar.querySelectorAll('[data-bulk]').forEach((button) => {
      const isDisabled = button.dataset.bulk !== 'all' && this.selectedIds.size === 0
      button.disabled = isDisabled
      button.classList.toggle('opacity-50', isDisabled)
    })
  }

  runBulkAction(action) {
    const visible = this.getVisibleItems(this.savedColors)
    const ids = [...this.selectedIds]
    // Everything selected, in the order shown on screen
    const colors = [...this.savedColors].sort(COMPARE[this.currentSort]).filter((color) => this.selectedIds.has(String(color.id)))

    switch (action) {
      case 'all':
        visible.forEach((color) => this.selectedIds.add(String(color.id)))
        this.refresh()
        break
      case 'palette':
        openEditDialog({
          title: 'New palette',
          item: { colors },
          onSave: ({ name, ...details }) => {
            const palette = paletteStore.add(name || `Palette ${new Date().toLocaleDateString()}`, itemHexes({ colors }), details)
            this.setMode(null)
            showToast(`Saved "${palette.name}"`, { actionLabel: 'View', onAction: () => this.showView('palettes') })
          }
        })
        break
      case 'tag':
        openEditDialog({
          title: `Add tags to ${plural(colors.length, 'color')}`,
          item: { colors },
          tagsOnly: true,
          onSave: ({ tags }) => colorStore.patch(ids, (color) => ({ tags: [...new Set([...color.tags, ...tags])] }))
        })
        break
      case 'favorite': {
        const isFavorite = colors.some((color) => !color.isFavorite)
        colorStore.patch(ids, { isFavorite })
        showToast(`${isFavorite ? 'Added' : 'Removed'} ${plural(colors.length, 'favorite')}`)
        break
      }
      case 'copy':
        copyText(itemHexes({ colors }).join(', '), `Copied ${plural(colors.length, 'color')}`, 'bulk')
        break
      case 'delete':
        removeWithUndo(colorStore, ids, `Deleted ${plural(colors.length, 'color')}`)
        break
    }
  }

  setupDragAndDrop(content) {
    const markTarget = (item, isTarget) => item?.classList.toggle('ring-2', isTarget)
    const itemOf = (e) => (this.mode === 'organize' ? e.target.closest('.color-item') : null)
    let draggedId = null

    content.addEventListener('dragstart', (e) => {
      const item = itemOf(e)
      if (!item) return
      draggedId = item.dataset.id
      e.dataTransfer.setData('text/plain', item.dataset.color)
      item.classList.add('opacity-50')
    })
    content.addEventListener('dragend', (e) => {
      draggedId = null
      itemOf(e)?.classList.remove('opacity-50')
    })
    content.addEventListener('dragover', (e) => {
      if (draggedId === null || !itemOf(e)) return
      e.preventDefault()
      markTarget(itemOf(e), true)
    })
    content.addEventListener('dragleave', (e) => markTarget(itemOf(e), false))
    content.addEventListener('drop', (e) => {
      const item = itemOf(e)
      if (draggedId === null || !item) return
      e.preventDefault()
      const id = draggedId
      draggedId = null
      markTarget(item, false)
      this.moveColor(id, item.dataset.id)
    })
  }

  /** Moves a color to the place of another one in "My Order". */
  moveColor(id, targetId) {
    localStorage.setItem(ORDERED_KEY, '1')
    colorStore.update((colors) => {
      const from = colors.findIndex((color) => String(color.id) === String(id))
      const to = colors.findIndex((color) => String(color.id) === String(targetId))
      if (from !== -1 && to !== -1) colors.splice(to, 0, colors.splice(from, 1)[0])
    })
  }

  sharePalette(palette) {
    const hexes = itemHexes(palette).map(normalizeHex).filter(Boolean)
    if (hexes.length === 0) return

    const params = new URLSearchParams({ name: palette.name, colors: hexes.join(',') })
    copyText(`${window.location.origin}/palette?${params.toString()}`, 'Palette link copied!', 'link')
  }

  dismissSharedPalette() {
    this.sharedPalette = null
    this.getElement('shared-palette-banner')?.remove()
  }

  importSharedPalette() {
    const hexes = (this.sharedPalette?.hexes || []).map(normalizeHex).filter(Boolean)
    if (hexes.length === 0) return

    const signature = hexes.join(',')
    const alreadyExists = paletteStore.load().some((palette) => itemHexes(palette).map(normalizeHex).join(',') === signature)
    if (!alreadyExists) {
      paletteStore.add(this.sharedPalette.name || 'Shared Palette', hexes, { tags: ['shared-link'] })
    }
    hexes.forEach((hex) => colorStore.add(hex, { tags: ['shared-link'] }))

    this.dismissSharedPalette()
    showToast('Shared palette imported!')
  }

  importData() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,.gpl,.css,.txt'
    
    input.onchange = () => {
      const file = input.files[0]
      if (file) {
        const reader = new FileReader()
        reader.onload = (event) => {
          try {
            const imported = this.parseImportFile(file.name, String(event.target.result || ''))
            const added = this.mergeImportedData(imported)
            showToast(`Imported ${plural(added.colors, 'color')} and ${plural(added.palettes, 'palette')}!`)
          } catch {
            alert('Unsupported or invalid import file format.')
          }
        }
        reader.readAsText(file)
      }
    }
    
    input.click()
  }

  exportData() {
    const format = this.getElement('export-format')?.value || 'json'
    const dateSuffix = new Date().toISOString().split('T')[0]

    if (format === 'json') {
      const data = {
        colors: this.savedColors,
        palettes: this.savedPalettes,
        exportDate: new Date().toISOString()
      }
      this.downloadTextFile(
        `color-awesome-export-${dateSuffix}.json`,
        JSON.stringify(data, null, 2),
        'application/json'
      )
      track('collection_export_start', 'json')
      showToast('JSON export started!')
      return
    }

    const exportColors = this.getExportColors()
    if (exportColors.length === 0) {
      showToast('Nothing to export yet.')
      return
    }

    if (format === 'gpl') {
      const content = this.buildGplContent(exportColors)
      this.downloadTextFile(
        `color-awesome-palette-${dateSuffix}.gpl`,
        content,
        'text/plain'
      )
      track('collection_export_start', 'gpl')
      showToast('GPL export started!')
      return
    }

    if (format === 'css') {
      const content = this.buildCssVariablesContent(exportColors)
      this.downloadTextFile(
        `color-awesome-palette-${dateSuffix}.css`,
        content,
        'text/css'
      )
      track('collection_export_start', 'css')
      showToast('CSS variables export started!')
    }
  }

  parseImportFile(fileName, content) {
    const lowerName = fileName.toLowerCase()

    if (lowerName.endsWith('.json')) {
      return this.parseJsonImport(content)
    }

    if (lowerName.endsWith('.gpl')) {
      return this.parseGplImport(content)
    }

    if (lowerName.endsWith('.css')) {
      return this.parseCssImport(content)
    }

    if (lowerName.endsWith('.txt')) {
      if (content.includes('GIMP Palette')) {
        return this.parseGplImport(content)
      }
      return this.parseCssImport(content)
    }

    try {
      return this.parseJsonImport(content)
    } catch {
      try {
        return this.parseGplImport(content)
      } catch {
        return this.parseCssImport(content)
      }
    }
  }

  parseJsonImport(content) {
    const parsed = JSON.parse(content)
    const imported = { colors: [], palettes: [] }

    if (Array.isArray(parsed)) {
      parsed.forEach((entry) => {
        const color = this.sanitizeImportedColor(entry)
        if (color) imported.colors.push(color)
      })
      return imported
    }

    if (Array.isArray(parsed.colors)) {
      parsed.colors.forEach((entry) => {
        const color = this.sanitizeImportedColor(entry)
        if (color) imported.colors.push(color)
      })
    }

    if (Array.isArray(parsed.palettes)) {
      parsed.palettes.forEach((entry) => {
        const palette = this.sanitizeImportedPalette(entry)
        if (palette) imported.palettes.push(palette)
      })
    }

    if (imported.colors.length === 0 && imported.palettes.length === 0) {
      throw new Error('No importable colors found')
    }

    return imported
  }

  parseGplImport(content) {
    const lines = content.split(/\r?\n/)
    let paletteName = 'Imported GPL Palette'
    const colors = []

    lines.forEach((line) => {
      const trimmed = line.trim()
      if (trimmed.startsWith('Name:')) {
        paletteName = trimmed.replace('Name:', '').trim() || paletteName
        return
      }

      const match = trimmed.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.+))?$/)
      if (!match) return

      const r = Math.max(0, Math.min(255, Number(match[1])))
      const g = Math.max(0, Math.min(255, Number(match[2])))
      const b = Math.max(0, Math.min(255, Number(match[3])))
      const hex = `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`
      const label = (match[4] || '').trim()
      colors.push({ ...this.createPaletteColor(hex), name: normalizeHex(label) || label === 'Untitled' ? '' : label })
    })

    if (colors.length === 0) {
      throw new Error('No colors found in GPL file')
    }

    return {
      colors: colors.map((color) => this.sanitizeImportedColor(color)),
      palettes: [
        {
          id: createId(),
          name: paletteName,
          colors,
          timestamp: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          tags: ['imported-gpl'],
          isFavorite: false,
          usageCount: 0
        }
      ]
    }
  }

  parseCssImport(content) {
    const matches = content.match(/#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g) || []
    const unique = [...new Set(matches.map((match) => normalizeHex(match)).filter(Boolean))]

    if (unique.length === 0) {
      throw new Error('No HEX colors found in CSS')
    }

    const paletteColors = unique.map((hex) => this.createPaletteColor(hex))

    return {
      colors: paletteColors.map((color) => this.sanitizeImportedColor(color)),
      palettes: [
        {
          id: createId(),
          name: 'Imported CSS Palette',
          colors: paletteColors,
          timestamp: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          tags: ['imported-css'],
          isFavorite: false,
          usageCount: 0
        }
      ]
    }
  }

  sanitizeImportedColor(entry) {
    if (typeof entry === 'string') return this.sanitizeImportedColor({ hex: entry })

    if (!entry || typeof entry !== 'object') return null
    const normalized = normalizeHex(entry.hex)
    if (!normalized) return null

    const rgb = hexToRgb(normalized)
    return {
      ...entry,
      hex: normalized,
      r: Number.isFinite(entry.r) ? entry.r : rgb.r,
      g: Number.isFinite(entry.g) ? entry.g : rgb.g,
      b: Number.isFinite(entry.b) ? entry.b : rgb.b,
      id: entry.id || createId(),
      timestamp: entry.timestamp || new Date().toISOString(),
      createdAt: entry.createdAt || entry.timestamp || new Date().toISOString(),
      lastUsed: entry.lastUsed || entry.timestamp || new Date().toISOString(),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      isFavorite: Boolean(entry.isFavorite),
      usageCount: Number.isFinite(entry.usageCount) ? entry.usageCount : 0
    }
  }

  sanitizeImportedPalette(entry) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.colors)) return null

    const colors = entry.colors
      .map((color) => {
        if (typeof color === 'string') {
          const normalized = normalizeHex(color)
          return normalized ? this.createPaletteColor(normalized) : null
        }
        const normalized = normalizeHex(color?.hex)
        if (!normalized) return null
        return {
          ...color,
          hex: normalized,
          rgb: color.rgb || hexToRgb(normalized),
          id: color.id || createId(),
          timestamp: color.timestamp || new Date().toISOString()
        }
      })
      .filter(Boolean)

    if (colors.length === 0) return null

    return {
      ...entry,
      id: entry.id || createId(),
      name: (entry.name || 'Imported Palette').toString().slice(0, 80),
      colors,
      timestamp: entry.timestamp || new Date().toISOString(),
      createdAt: entry.createdAt || entry.timestamp || new Date().toISOString(),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      isFavorite: Boolean(entry.isFavorite),
      usageCount: Number.isFinite(entry.usageCount) ? entry.usageCount : 0
    }
  }

  createPaletteColor(hex) {
    const normalized = normalizeHex(hex)
    const rgb = hexToRgb(normalized)
    return {
      hex: normalized,
      rgb,
      timestamp: new Date().toISOString(),
      id: createId()
    }
  }

  mergeImportedData(imported) {
    const added = { colors: 0, palettes: 0 }
    // Ids from another browser may already be in use here
    const withFreeId = (item, items) => (
      items.some(({ id }) => String(id) === String(item.id)) ? { ...item, id: createId() } : item
    )

    const signatures = new Set(paletteStore.load().map((palette) => this.getPaletteSignature(palette)))
    const newPalettes = imported.palettes.filter((palette) => {
      const signature = this.getPaletteSignature(palette)
      return !signatures.has(signature) && signatures.add(signature)
    })
    paletteStore.update((palettes) => {
      newPalettes.forEach((palette) => palettes.push(withFreeId(palette, palettes)))
      added.palettes = newPalettes.length
    }, { silent: true })

    colorStore.update((colors) => {
      const hexes = new Set(colors.map((color) => normalizeHex(color.hex)))
      const candidates = [
        ...imported.colors,
        ...newPalettes.flatMap((palette) => palette.colors.map((color) => this.sanitizeImportedColor(color.hex)))
      ]
      candidates.forEach((color) => {
        if (hexes.has(color.hex)) return
        hexes.add(color.hex)
        colors.push(withFreeId(color, colors))
        added.colors += 1
      })
    })

    return added
  }

  getPaletteSignature(palette) {
    const hexes = itemHexes(palette).map(normalizeHex).filter(Boolean)
    return `${palette.name.trim().toLowerCase()}:${hexes.join(',')}`
  }

  // Unique colors of the current view, with their names where they have one
  getExportColors() {
    const colors = new Map()
    const source = this.currentView === 'palettes' ? this.savedPalettes.flatMap((palette) => palette.colors) : this.savedColors
    source.forEach((color) => {
      const hex = normalizeHex(color.hex)
      if (hex && !colors.has(hex)) colors.set(hex, { hex, name: color.name || colorStore.find(hex)?.name || '' })
    })
    return [...colors.values()]
  }

  buildGplContent(colors) {
    return [
      'GIMP Palette',
      `Name: Color Awesome ${this.currentView === 'palettes' ? 'Palettes' : 'Colors'}`,
      'Columns: 8',
      '#',
      ...colors.map(({ hex, name }) => {
        const { r, g, b } = hexToRgb(hex)
        return `${r} ${g} ${b} ${name.replace(/\s+/g, ' ') || hex}`
      })
    ].join('\n')
  }

  buildCssVariablesContent(colors) {
    const used = new Set()
    const variables = colors.map(({ hex, name }, index) => {
      const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
      const isUsable = slug && !used.has(slug)
      if (isUsable) used.add(slug)
      return `  --${isUsable ? slug : `color-awesome-${index + 1}`}: ${hex};`
    })
    return [
      `/* Exported from Color Awesome on ${new Date().toISOString()} */`,
      ':root {',
      ...variables,
      '}'
    ].join('\n')
  }

  downloadTextFile(fileName, content, mimeType) {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()

    URL.revokeObjectURL(url)
  }

  clearAll() {
    const isColors = this.currentView === 'colors'
    const items = isColors ? this.savedColors : this.savedPalettes
    if (items.length === 0) return

    const label = plural(items.length, isColors ? 'color' : 'palette')
    if (!confirm(`Delete ${label} from your collection?`)) return
    removeWithUndo(isColors ? colorStore : paletteStore, items.map((item) => item.id), `Deleted ${label}`)
  }
}
