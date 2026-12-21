/**
 * How much room the floating tab bar takes, in one place.
 *
 * The bar is 64pt tall and sits `insets.bottom + 8` from the bottom edge, so every scroll
 * container has to clear that plus its own breathing room. Screens used to hardcode their own
 * numbers, which is how content ended up under the bar on one screen and not another.
 */
export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_GAP = 8;

/** Bottom padding for a scroll container that has to clear the tab bar. */
export function tabBarClearance(insetBottom: number, extra: number): number {
  return insetBottom + TAB_BAR_GAP + TAB_BAR_HEIGHT + extra;
}
