/** Recheck the current viewport because observer callbacks can be stale after a layout shift. */
export function visibleHeading(
  rect: Pick<DOMRectReadOnly, "top" | "bottom" | "left" | "right" | "height" | "width">,
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  if (rect.height <= 0 || rect.width <= 0) return false;
  const height = Math.max(0, Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0));
  const width = Math.max(0, Math.min(rect.right, viewportWidth) - Math.max(rect.left, 0));
  return height * width >= rect.height * rect.width / 2;
}
