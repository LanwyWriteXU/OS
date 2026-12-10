/**
 * Scrubbing a window row that is wider than the screen.
 *
 * With more windows than fit, the preview row scrolls — but a horizontal
 * scrollbar under a dock fly-out is unusable, and the fly-out closes as soon
 * as the pointer leaves it. So the pointer's place along the row becomes the
 * scroll position: a third of the way across shows a third of the way
 * through. Sweeping the mouse sideways walks the row, the same gesture as
 * looking along a shelf.
 *
 * The mapping is across the panel rather than the screen: the panel only
 * covers part of the screen, so a screen-based mapping would leave both ends
 * of the row unreachable. The outer 15% on each side is dead zone, so the
 * first and last tiles sit still under the pointer instead of sliding away
 * the moment you try to click them.
 *
 * Eased rather than snapped, so short moves do not jump the tiles around.
 */

/** Fraction of the row width at each end where the scroll sits at its limit. */
const DEAD_ZONE = 0.15;

export function installPreviewScroll(root: HTMLElement): void {
  let pointerX = 0;
  let frame = 0;
  /** Set once the pointer has moved sideways inside the row. Until then the
   *  row keeps whatever offset it opened with, so merely arriving on the
   *  fly-out does not yank it to the middle. */
  let engaged = false;
  let entryX = 0;
  let lastRow: HTMLElement | null = null;

  const step = () => {
    frame = 0;
    const row = root.querySelector<HTMLElement>('.win-preview.scrolly');
    if (!row) {
      lastRow = null;
      return;
    }
    if (row !== lastRow) {
      lastRow = row;
      engaged = false;
      entryX = pointerX;
    }
    const max = row.scrollWidth - row.clientWidth;
    if (max <= 1) return;
    if (!engaged) {
      if (Math.abs(pointerX - entryX) < 14) return;
      engaged = true;
    }
    const r = row.getBoundingClientRect();
    const raw = (pointerX - r.left) / Math.max(1, r.width);
    // Saturate at the ends: reaching the first or last tile should not need
    // pixel precision right on the panel border.
    const ratio = Math.min(1, Math.max(0, (raw - DEAD_ZONE) / (1 - DEAD_ZONE * 2)));
    const target = ratio * max;
    const delta = target - row.scrollLeft;
    if (Math.abs(delta) < 0.6) {
      row.scrollLeft = target;
      return;
    }
    row.scrollLeft += delta * 0.32;
    frame = requestAnimationFrame(step);
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      pointerX = e.clientX;
      if (!frame) frame = requestAnimationFrame(step);
    },
    { passive: true },
  );
}
