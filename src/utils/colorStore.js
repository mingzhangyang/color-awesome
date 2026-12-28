import { track } from './analytics.js'

/**
 * Single source of truth for saved colors and palettes (localStorage).
 *
 * Every change re-reads storage first, so a second open tab or view never
 * overwrites colors that were saved elsewhere in the meantime. Views use
 * `watchSaved` to stay in sync with changes made anywhere.
 */

const MAX_NAME_LENGTH = 80
const CHANGE_EVENT = 'saved-colors-changed'

/** Calls `onChange` after saved items change, for as long as `container` is on the page. */
export function watchSaved(container, onChange) {
  const listener = () => {
    if (container.isConnected) {
      onChange()
      return
    }
    window.removeEventListener(CHANGE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
  window.addEventListener(CHANGE_EVENT, listener)
  window.addEventListener('storage', listener) // changes made in another tab
}

export function normalizeHex(value) {
  if (!value || typeof value !== 'string') return null

  let hex = value.trim().toLowerCase()
  if (!hex.startsWith('#')) hex = `#${hex}`
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    hex = `#${[...hex.slice(1)].map((char) => char + char).join('')}`
  }
  return /^#[0-9a-f]{6}$/.test(hex) ? hex : null
}

export function hexToRgb(value) {
  const hex = normalizeHex(value) || '#000000'
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
  return { r, g, b }
}

export function hexToHsl(value) {
  const { r, g, b } = hexToRgb(value)
  const [red, green, blue] = [r / 255, g / 255, b / 255]
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const l = (max + min) / 2
  const delta = max - min
  if (delta === 0) return { h: 0, s: 0, l: l * 100 }

  const s = delta / (1 - Math.abs(2 * l - 1))
  let h
  if (max === red) h = ((green - blue) / delta + 6) % 6
  else if (max === green) h = (blue - red) / delta + 2
  else h = (red - green) / delta + 4
  return { h: h * 60, s: s * 100, l: l * 100 }
}

/** @type {[upTo: number, family: string][]} */
const HUE_FAMILIES = [
  [15, 'red'], [45, 'orange'], [70, 'yellow'], [165, 'green'],
  [195, 'teal'], [255, 'blue'], [290, 'purple'], [345, 'pink'], [361, 'red']
]

/** Everyday color word for a HEX value, so "blue" finds every blue. */
export function colorFamily(value) {
  const { h, s, l } = hexToHsl(value)
  if (l < 8) return 'black'
  if (l > 95) return 'white'
  if (s < 12) return 'gray'
  const family = HUE_FAMILIES.find(([limit]) => h < limit)[1]
  if (family === 'orange' && l < 40) return 'brown'
  if (family === 'red' && l > 75) return 'pink'
  if (family === 'pink' && h < 320 && l < 45) return 'purple'
  return family
}

export function parseTags(text) {
  return [...new Set(String(text).split(',').map((tag) => tag.trim()).filter(Boolean))]
}

export function createId() {
  return Date.now() + Math.random()
}

function cleanItem(item) {
  const cleaned = {
    ...item,
    id: item.id ?? createId(),
    tags: Array.isArray(item.tags) ? item.tags.map(String) : []
  }
  if (item.name !== undefined) cleaned.name = String(item.name ?? '').slice(0, MAX_NAME_LENGTH)
  return cleaned
}

function createStore(key, isValid, clean = cleanItem) {
  const read = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const write = (items) => {
    localStorage.setItem(key, JSON.stringify(items))
    return items
  }

  const load = () => {
    const stored = read()
    const items = stored.filter((item) => item && typeof item === 'object' && isValid(item)).map(clean)
    // Items from early versions have no id; store the new ones so they stay stable.
    return stored.some((item) => item && item.id == null) ? write(items) : items
  }

  /** Applies `change` to the latest stored items; it may mutate them or return a new array. */
  const update = (change, { silent = false } = {}) => {
    const items = load()
    const saved = write(change(items) || items)
    if (!silent) window.dispatchEvent(new Event(CHANGE_EVENT))
    return saved
  }

  return {
    load,
    update,

    /** Removes items and returns what `restore` needs to put them back. */
    remove(ids) {
      const wanted = new Set([...ids].map(String))
      const removed = []
      update((items) => {
        items.forEach((item, index) => {
          if (wanted.has(String(item.id))) removed.push({ index, item })
        })
        return items.filter((item) => !wanted.has(String(item.id)))
      })
      return removed
    },

    restore(removed) {
      update((items) => {
        removed.forEach(({ index, item }) => {
          if (!items.some(({ id }) => String(id) === String(item.id))) items.splice(index, 0, item)
        })
      })
    },

    /** Copying an item counts as using it. Silent, so the list does not jump under the cursor. */
    recordUse(id) {
      this.patch([id], (item) => ({
        usageCount: (item.usageCount || 0) + 1,
        lastUsed: new Date().toISOString()
      }), { silent: true })
    },

    /** Merges `changes` into every item with a matching id. */
    patch(ids, changes, options) {
      const wanted = new Set([...ids].map(String))
      let favoriteEvent = ''
      const saved = update((items) => items.map((item) => {
        if (!wanted.has(String(item.id))) return item
        const next = { ...item, ...(typeof changes === 'function' ? changes(item) : changes) }
        if (Boolean(next.isFavorite) !== Boolean(item.isFavorite)) {
          favoriteEvent = next.isFavorite ? 'favorite_add' : 'favorite_remove'
        }
        return next
      }), options)
      // One event per committed action, including multi-select and the editor.
      if (favoriteEvent) track(favoriteEvent, key === 'savedColors' ? 'color' : 'palette')
      return saved
    }
  }
}

const colors = createStore('savedColors', (item) => typeof item.hex === 'string')

export const colorStore = {
  ...colors,

  find(value) {
    const hex = normalizeHex(value)
    return hex ? colors.load().find((color) => normalizeHex(color.hex) === hex) || null : null
  },

  /** Saves a color once; returns the stored color, or null for an invalid value. */
  add(value, extra = {}) {
    const hex = normalizeHex(value)
    if (!hex) return null
    const existing = this.find(hex)
    if (existing) return existing

    const now = new Date().toISOString()
    const color = {
      id: createId(),
      hex,
      ...hexToRgb(hex),
      name: '',
      tags: [],
      isFavorite: false,
      usageCount: 0,
      timestamp: now,
      createdAt: now,
      lastUsed: now,
      ...extra
    }
    colors.update((items) => { items.push(color) })
    track('collection_save', 'color')
    return color
  },

  savedHexes() {
    return new Set(colors.load().map((color) => normalizeHex(color.hex)))
  }
}

const palettes = createStore('savedPalettes', (item) => Array.isArray(item.colors), (item) => ({
  ...cleanItem(item),
  name: String(item.name || 'Untitled palette').slice(0, MAX_NAME_LENGTH),
  colors: item.colors.filter((color) => color && typeof color.hex === 'string')
}))

export const paletteStore = {
  ...palettes,

  add(name, hexes, extra = {}) {
    const now = new Date().toISOString()
    const palette = {
      id: createId(),
      name,
      colors: hexes.map(normalizeHex).filter(Boolean).map((hex) => ({
        id: createId(), hex, rgb: hexToRgb(hex), timestamp: now
      })),
      tags: [],
      isFavorite: false,
      usageCount: 0,
      timestamp: now,
      createdAt: now,
      lastUsed: now,
      ...extra
    }
    palettes.update((items) => { items.push(palette) })
    track('collection_save', 'palette')
    return palette
  }
}

/** All tags in use on colors and palettes. */
export function savedTags() {
  return [...new Set([...colors.load(), ...palettes.load()].flatMap((item) => item.tags))].sort()
}
