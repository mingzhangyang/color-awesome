/** Shared by the browser tests. */

// Cards slide up as they scroll into view, which can move a control out from
// under the pointer in the middle of a click or drag.
export const stopAnimations = (context) => context.addInitScript(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style')
    style.textContent = '*, *::before, *::after { animation: none !important; transition: none !important }'
    document.head.append(style)
  })
})

// Phones show the bottom navigation instead of the top one, so click whichever is visible
export const openView = (page, view) => page.locator(`[data-view="${view}"]:visible`).and(page.getByRole('button')).click()
