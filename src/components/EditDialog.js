import { hexToHsl, hexToRgb, parseTags, savedTags } from '../utils/colorStore.js'
import { escapeHtml } from '../utils/html.js'
import { showToast } from '../utils/toast.js'

function describeColor(hex) {
  const { r, g, b } = hexToRgb(hex)
  const { h, s, l } = hexToHsl(hex)
  return [
    hex,
    `rgb(${r}, ${g}, ${b})`,
    `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`
  ]
}

/**
 * Edits the name, tags and favorite flag of a saved color or palette.
 * Pass `item.hex` for a color, or `item.colors` for a palette. With `tagsOnly`
 * the dialog collects tags to add to several colors at once.
 */
export function openEditDialog({ title, item, tagsOnly = false, onSave, onOpenColor = null, onClose = null }) {
  document.getElementById('edit-dialog')?.remove()

  const hexes = item.hex ? [item.hex] : (item.colors || []).map((color) => color.hex)
  const suggestedTags = savedTags()
  const savedOn = new Date(item.createdAt || item.timestamp || NaN)
  const dialog = document.createElement('div')
  dialog.id = 'edit-dialog'
  dialog.className = 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50'
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-modal', 'true')
  dialog.setAttribute('aria-labelledby', 'edit-dialog-title')
  dialog.setAttribute('data-modal', '')
  dialog.tabIndex = -1
  dialog.innerHTML = `
    <form class="bg-white rounded-xl shadow-xl w-full max-w-md max-h-full overflow-y-auto p-5 space-y-4">
      <div class="flex justify-between items-start gap-3">
        <h3 class="text-lg font-semibold" id="edit-dialog-title">${escapeHtml(title)}</h3>
        <button type="button" class="w-11 h-11 -mt-2 -mr-2 rounded text-slate-500 hover:bg-slate-100" data-close aria-label="Close">✕</button>
      </div>
      <div class="flex h-16 rounded-lg overflow-hidden border border-slate-200">
        ${hexes.map((hex) => `<div class="flex-1" style="background-color: ${escapeHtml(hex)}"></div>`).join('')}
      </div>
      ${item.hex ? `
        <div class="flex flex-wrap gap-2">
          ${describeColor(item.hex).map((value) => `
            <button type="button" class="btn-sm font-mono" data-copy="${escapeHtml(value)}" title="Copy ${escapeHtml(value)}">${escapeHtml(value)}</button>
          `).join('')}
        </div>
      ` : ''}
      ${tagsOnly ? '' : `
        <label class="block text-sm font-medium text-slate-700">
          Name
          <input name="name" class="input-field mt-1" maxlength="80" autocomplete="off" placeholder="e.g. ${item.hex ? 'Brand blue' : 'Summer campaign'}" value="${escapeHtml(item.name || '')}">
        </label>
      `}
      <div>
        <label class="block text-sm font-medium text-slate-700">
          Tags, separated by commas
          <input name="tags" class="input-field mt-1" autocomplete="off" placeholder="e.g. brand, summer" value="${escapeHtml((item.tags || []).join(', '))}">
        </label>
        <div class="flex flex-wrap gap-2 mt-2" ${suggestedTags.length ? '' : 'hidden'}>
          ${suggestedTags.map((tag) => `
            <button type="button" class="btn-sm" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>
          `).join('')}
        </div>
      </div>
      ${tagsOnly ? '' : `
        <label class="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" name="favorite" class="w-5 h-5" ${item.isFavorite ? 'checked' : ''}>
          Favorite
        </label>
      `}
      ${Number.isNaN(savedOn.getTime()) ? '' : `<p class="text-xs text-slate-500">Saved on ${savedOn.toLocaleDateString()}</p>`}
      <div class="flex flex-wrap justify-end gap-2">
        ${onOpenColor ? '<button type="button" class="btn-secondary mr-auto" data-open>Open in Converter</button>' : ''}
        <button type="button" class="btn-secondary" data-close>Cancel</button>
        <button type="submit" class="btn-primary">Save</button>
      </div>
    </form>
  `

  const form = dialog.querySelector('form')
  const field = (name) => /** @type {HTMLInputElement} */ (form.elements.namedItem(name))
  const tagsInput = field('tags')
  const close = () => {
    dialog.remove()
    onClose?.()
  }

  const markActiveTags = () => {
    const active = parseTags(tagsInput.value)
    const buttons = /** @type {NodeListOf<HTMLElement>} */ (form.querySelectorAll('[data-tag]'))
    buttons.forEach((button) => {
      const isActive = active.includes(button.dataset.tag)
      button.setAttribute('aria-pressed', String(isActive))
      button.classList.toggle('ring-2', isActive)
      button.classList.toggle('ring-primary-500', isActive)
    })
  }

  dialog.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target)
    if (target === dialog || target.closest('[data-close]')) {
      close()
    } else if (target.closest('[data-open]')) {
      dialog.remove()
      onOpenColor(item.hex)
    } else if (target.dataset.copy) {
      navigator.clipboard.writeText(target.dataset.copy)
      showToast(`Copied ${target.dataset.copy}`)
    } else if (target.dataset.tag) {
      const tags = parseTags(tagsInput.value)
      const tag = target.dataset.tag
      tagsInput.value = (tags.includes(tag) ? tags.filter((value) => value !== tag) : [...tags, tag]).join(', ')
      markActiveTags()
    }
  })

  dialog.addEventListener('keydown', (e) => {
    // Page shortcuts such as "1" must not switch the view behind the dialog
    e.stopPropagation()
    if (e.key === 'Escape') {
      close()
    } else if (e.key === 'Tab') {
      const focusable = [.../** @type {NodeListOf<HTMLElement>} */ (form.querySelectorAll('button, input'))]
        .filter((element) => !element.closest('[hidden]'))
      const edge = e.shiftKey ? focusable[0] : focusable.at(-1)
      if (document.activeElement === edge || document.activeElement === dialog) {
        e.preventDefault()
        ;(e.shiftKey ? focusable.at(-1) : focusable[0]).focus()
      }
    }
  })
  tagsInput.addEventListener('input', markActiveTags)

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    onSave({
      tags: parseTags(tagsInput.value),
      ...(tagsOnly ? {} : {
        name: field('name').value.trim(),
        isFavorite: field('favorite').checked
      })
    })
    close()
  })

  document.body.appendChild(dialog)
  markActiveTags()
  field(tagsOnly ? 'tags' : 'name').focus()
  return dialog
}
