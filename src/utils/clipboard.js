import { track } from './analytics.js'
import { showToast } from './toast.js'

export async function copyText(text, message, method) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    showToast('Could not copy to the clipboard', { type: 'error' })
    track('copy_failed', method)
    return false
  }
  showToast(message)
  track(method === 'link' ? 'share_link_copy' : 'color_copy', method)
  return true
}
