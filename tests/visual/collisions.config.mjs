/**
 * Selectors that `collectViewportCollisions` (helpers.mjs) relies on.
 *
 * Why this file exists: a guard that queries a selector which no longer exists
 * silently passes forever (the rect is null, so no overlap is ever reported).
 * The collision helper now fails loudly when any selector listed here matches
 * nothing on its route. When you rename or remove one of these classes, update
 * this list and the matching check in helpers.mjs in the same change.
 *
 * Keys are route paths; '*' applies to every route. Presence only (not
 * visibility), because some elements are intentionally hidden at some widths.
 */
export const GUARD_SELECTORS = {
  '*': [
    '.mast-brand',
    '.mast-nav',
    '.mast-actions',
    '.footer-col-left',
    '.footer-col-right',
  ],
  '/labs/': [
    '.dm-float-card--top',
    '.dm-float-card--bottom',
    '.dm-center-hit',
    '.dm-view-switch',
    '.dm-float-rail',
    '.dm-index-rows',
    '.dm-grid-hits',
    '.vinyl-bleed',
  ],
};
