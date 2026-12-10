/**
 * Taskbar reordering by direct manipulation.
 *
 * Same rules as the dock (see ui/dock-drag.ts): the button sticks to the
 * cursor, the slot it came from stays behind as a dimmed marker, and the
 * neighbours slide aside with FLIP while the pointer is still moving.
 *
 * The native HTML5 drag that used to be here drew the browser's own copy, so
 * the bar only rearranged after the drop — and on some platforms it showed a
 * plain pointer instead of the button at all.
 */

const DRAG_THRESHOLD = 5;

export function installTaskbarDrag(root: HTMLElement, commit: (order: string[]) => void): void {
  let press: { el: HTMLElement; x: number; y: number } | null = null;
  let drag: { el: HTMLElement; ghost: HTMLElement; grabX: number; grabY: number } | null = null;

  /** Pinned buttons only: a running app that is not pinned has no slot to
   *  trade, and reordering it would be lost on the next render anyway. */
  const items = () =>
    Array.from(root.querySelectorAll<HTMLElement>('.tb-center .tb-btn[data-app][data-movable="yes"]'));

  const startGhost = (el: HTMLElement, e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost', 'tb-ghost');
    ghost.style.width = `${r.width}px`;
    ghost.style.height = `${r.height}px`;
    ghost.style.left = `${r.left}px`;
    ghost.style.top = `${r.top}px`;
    ghost.style.transform = '';
    ghost.style.opacity = '';
    document.body.appendChild(ghost);

    el.style.opacity = '0.28';
    el.style.transition = 'none';
    drag = { el, ghost, grabX: e.clientX - r.left, grabY: e.clientY - r.top };
  };

  const reflow = (clientX: number) => {
    if (!drag) return;
    const row = items().filter((el) => el !== drag!.el);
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

    const before = new Map<HTMLElement, DOMRect>();
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('.tb-center .tb-btn'))) {
      before.set(el, el.getBoundingClientRect());
    }

    if (anchor === current.nextElementSibling) return;
    if (anchor) {
      if (anchor === current) return;
      parent.insertBefore(current, anchor);
    } else {
      // Past the last pinned item: park it after that one, never behind the
      // unpinned run that follows.
      const last = row[row.length - 1];
      if (!last) return;
      if (last === current.previousElementSibling) return;
      last.after(current);
    }

    for (const el of Array.from(root.querySelectorAll<HTMLElement>('.tb-center .tb-btn'))) {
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
    drag.el.style.transform = '';
    const order = items()
      .map((el) => el.dataset.app || '')
      .filter(Boolean);
    drag = null;
    press = null;
    if (order.length) commit(order);
    // A drag that ends on the button still fires a click; that would launch
    // the app the user just moved.
    const swallow = (ev: Event) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    document.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', swallow, true), 0);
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
    const el = (e.target as Element).closest('.tb-btn') as HTMLElement | null;
    if (!el || el.dataset.movable !== 'yes') return;
    press = { el, x: e.clientX, y: e.clientY };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  });
}
