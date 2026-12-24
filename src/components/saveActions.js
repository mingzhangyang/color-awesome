import { colorStore, normalizeHex, paletteStore } from '../utils/colorStore.js'
import { escapeHtml } from '../utils/html.js'
import { showToast } from '../utils/toast.js'
import { openEditDialog } from './EditDialog.js'

export function openColorEditor(color, options = {}) {
  openEditDialog({
    title: 'Edit color',
    item: color,
    onSave: (changes) => colorStore.patch([color.id], changes),
    ...options
  })
}

export function openPaletteEditor(palette, options = {}) {
  openEditDialog({
    title: 'Edit palette',
    item: palette,
    onSave: ({ name, ...changes }) => paletteStore.patch([palette.id], { name: name || palette.name, ...changes }),
    ...options
  })
}

/** Saves a color in one click; naming it is offered, never required. */
export function saveColor(hex) {
  const color = colorStore.add(hex)
  if (!color) return
  showToast('Saved to My Colors', {
    actionLabel: 'Add name',
    onAction: () => openColorEditor(colorStore.find(color.hex) || color)
  })
}

export function savePalette(name, hexes) {
  const palette = paletteStore.add(name, hexes)
  showToast(`Saved "${name}"`, {
    actionLabel: 'Rename',
    onAction: () => openPaletteEditor(palette)
  })
}

/** Removes items without a confirmation, because it can be undone. */
export function removeWithUndo(store, ids, message) {
  const removed = store.remove(ids)
  if (removed.length === 0) return
  showToast(message, {
    type: 'neutral',
    actionLabel: 'Undo',
    onAction: () => store.restore(removed)
  })
}

function describeSaveButton(hex, savedHexes) {
  const isSaved = savedHexes.has(normalizeHex(hex))
  return {
    isSaved,
    icon: isSaved ? '♥' : '♡',
    tone: isSaved ? 'text-rose-600' : 'text-slate-500',
    label: isSaved ? `Remove ${hex} from My Colors` : `Save ${hex} to My Colors`
  }
}

/** Heart button that belongs to a swatch; `handleSaveButtonClick` makes it work. */
export function renderSaveButton(hex, savedHexes) {
  const { isSaved, icon, tone, label } = describeSaveButton(hex, savedHexes)
  return `
    <button type="button"
            class="save-swatch-btn w-11 h-11 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xl leading-none hover:bg-slate-100 ${tone}"
            data-hex="${escapeHtml(hex)}" aria-pressed="${isSaved}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon}</button>
  `
}

/** Brings heart buttons already on the page in line with storage. */
export function updateSaveButtons(container) {
  const savedHexes = colorStore.savedHexes()
  container.querySelectorAll('.save-swatch-btn').forEach((button) => {
    const { isSaved, icon, label } = describeSaveButton(button.dataset.hex, savedHexes)
    button.classList.toggle('text-rose-600', isSaved)
    button.classList.toggle('text-slate-500', !isSaved)
    button.setAttribute('aria-pressed', String(isSaved))
    button.setAttribute('aria-label', label)
    button.title = label
    button.textContent = icon
  })
}

/** Returns true when the click was on a heart button. */
export function handleSaveButtonClick(event) {
  const button = event.target.closest('.save-swatch-btn')
  if (!button) return false

  const existing = colorStore.find(button.dataset.hex)
  if (existing) {
    removeWithUndo(colorStore, [existing.id], `Removed ${existing.name || existing.hex}`)
  } else {
    saveColor(button.dataset.hex)
  }
  return true
}
