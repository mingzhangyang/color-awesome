/** Shared by the browser tests. */

// Phones show the bottom navigation instead of the top one, so click whichever is visible
export const openView = (page, view) => page.locator(`[data-view="${view}"]:visible`).and(page.getByRole('button')).click()
