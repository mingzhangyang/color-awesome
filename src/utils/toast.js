const TONES = { success: 'bg-green-700', error: 'bg-red-600', neutral: 'bg-slate-800' }

function getStack() {
  let stack = document.getElementById('toast-stack')
  if (!stack) {
    stack = document.createElement('div')
    stack.id = 'toast-stack'
    // Above dialogs, and clear of the mobile navigation bar on small screens
    stack.className = 'fixed bottom-24 md:bottom-4 right-4 z-[60] flex flex-col items-end gap-2'
    stack.setAttribute('role', 'status')
    stack.setAttribute('aria-live', 'polite')
    document.body.appendChild(stack)
  }
  return stack
}

/** Shows a short message, optionally with one action such as "Undo". */
export function showToast(message, { type = 'success', actionLabel = '', onAction = null } = {}) {
  const toast = document.createElement('div')
  toast.className = `toast-item flex items-center gap-3 text-white px-4 py-2 rounded-lg shadow-lg animate-slide-up ${TONES[type] || TONES.success}`

  const text = document.createElement('span')
  text.textContent = message
  toast.appendChild(text)

  if (actionLabel) {
    const action = document.createElement('button')
    action.type = 'button'
    action.className = 'toast-action font-semibold underline underline-offset-2 px-3 -mr-3 -my-2 min-h-[44px] rounded hover:bg-white/20'
    action.textContent = actionLabel
    action.addEventListener('click', () => {
      toast.remove()
      onAction?.()
    })
    toast.appendChild(action)
  }

  getStack().appendChild(toast)
  setTimeout(() => toast.remove(), actionLabel ? 7000 : 2000)
  return toast
}
