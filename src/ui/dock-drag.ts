/**
 * Dock reordering by direct manipulation.
 *
 * The old path used HTML5 drag-and-drop: the browser drew a ghost, nothing
 * moved until you let go, and the row jumped at the end. Android and iOS do
 * the opposite — the icon sticks to your finger, the rest of the row opens a
 * gap and slides into place while you are still moving.
 *
 * Implemented with pointer events plus FLIP: the dragged button gets a fixed
 * copy that follows the cursor, the real button stays as a dimmed placeholder,
 * and every time the placeholder crosses a neighbour the DOM is reordered and
 * the resulting jump is inverted into a transform that animates back to zero.
 *
 * Magnification is paused for the duration (see ui/dock-magnify.ts) because
 * both modules write `transform` on the same elements.
 */

const DRAG_THRESHOLD = 5;

export function installDockDrag(root: HTMLElement, commit: (order: string[]) => void): void {
  let press: { el: HTMLElement; x: number; y: number } | null = null;
  let drag: {
    el: HTMLElement;
    ghost: HTMLElement;
    grabX: number;
    grabY: number;
  } | null = null;

  const dock = () => root.querySelector<HTMLElement>('.dock');
  const apps = () => Array.from(root.querySelectorAll<HTMLElement>('.dock .dock-app[data-app]'));

  const startGhost = (el: HTMLElement, e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    ghost.style.width = `${r.width}px`;
    ghost.style.height = `${r.height}px`;
    ghost.style.left = `${r.left}px`;
    ghost.style.top = `${r.top}px`;
    // The magnifier writes a scale into the button's inline transform; the
    // clone must not inherit it or it fights the ghost's own sizing.
    ghost.style.transform = '';
    ghost.style.opacity = '';
    document.body.appendChild(ghost);

    // The real button stays behind as a dimmed slot marker.
    el.style.opacity = '0.28';
    el.style.transition = 'none';
    (window as any).__dockDragging = true;
    drag = { el, ghost, grabX: e.clientX - r.left, grabY: e.clientY - r.top };
  };

  /** Moves the placeholder to the slot the cursor is over. */
  const reflow = (clientX: number) => {
    if (!drag) return;
    const row = apps().filter((el) => el !== drag!.el);
    let anchor: HTMLElement | null = null;
    for (const el of row) {
      const b = el.getBoundingClientRect();
      if (clientX < b.left + b.width / 2) {
        anchor = el;
        break;
      }
    }
    const current = drag.el;
    const parent = current.parentElement;
    if (!parent) return;
    const nextPos = anchor ?? null;
    if (nextPos === current.nextElementSibling) return;
    if (nextPos === current) return;

    // FLIP: measure, move, then invert the visual jump and animate it away.
    const before = new Map<HTMLElement, DOMRect>();
    for (const el of apps()) before.set(el, el.getBoundingClientRect());
    if (nextPos) parent.insertBefore(current, nextPos);
    else parent.insertBefore(current, parent.querySelector('.dock-launch'));
    for (const el of apps()) {
      if (el === current) continue;
      const old = before.get(el);
      if (!old) continue;
      const now = el.getBoundingClientRect();
      const dx = old.left - now.left;
      if (!dx) continue;
      el.style.transition = 'none';
      el.style.transform = `translateX(${dx}px)`;
      requestAnimationFrame(() => {
        el.style.transition = 'transform 0.16s ease-out';
        el.style.transform = '';
      });
    }
  };

  const end = () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
    if (!drag) {
      press = null;
      return;
    }
    drag.ghost.remove();
    drag.el.style.opacity = '';
    drag.el.style.transition = '';
    (window as any).__dockDragging = false;
    const ids = apps()
      .map((el) => el.dataset.app || '')
      .filter(Boolean);
    const el = drag.el;
    drag = null;
    press = null;
    // Let the shell re-render from the new order and persist it.
    if (ids.length) commit(ids);
    el.style.transform = '';
  };

  const onUp = () => end();

  const onMove = (e: PointerEvent) => {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_THRESHOLD) return;
      startGhost(press.el, e);
      if (!drag) return;
    }
    e.preventDefault();
    const g = drag!.ghost;
    g.style.left = `${e.clientX - drag!.grabX}px`;
    g.style.top = `${e.clientY - drag!.grabY}px`;
    reflow(e.clientX);
  };

  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = (e.target as Element).closest('.dock-app') as HTMLElement | null;
    if (!el) return;
    if (el.classList.contains('dock-min') || el.classList.contains('dock-launch')) return;
    press = { el, x: e.clientX, y: e.clientY };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  });
}
