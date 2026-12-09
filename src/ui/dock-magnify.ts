/**
 * Dock magnification driven by the pointer's horizontal position.
 *
 * A hover-only scale makes the bar behave like a row of switches: an icon
 * flips to "big" when the cursor lands on it, and the neighbours are guessed
 * with sibling selectors. The Mac dock computes a scale for *every* icon from
 * its distance to the cursor, so the row bends as one continuous curve.
 *
 * This runs on requestAnimationFrame and writes transforms directly. Doing it
 * through the OML render path would rebuild the whole shell on every mouse
 * move, which is absurd; the dock's DOM is stable enough to touch by hand.
 */

const MAX_SCALE = 1.42;
/** How far the influence reaches either side of the cursor, in px. */
const REACH = 100;
/** Falloff exponent — higher pulls the bump tighter around the cursor. */
const FALLOFF = 2.2;

export function installDockMagnify(root: HTMLElement): void {
  let frame = 0;
  let pointerX = Number.NaN;
  let active = false;

  const items = () => Array.from(root.querySelectorAll<HTMLElement>('.dock .dock-app'));

  /** Layout X of an element, ignoring any transform currently applied. */
  const layoutX = (el: HTMLElement): number => {
    let x = 0;
    let node: HTMLElement | null = el;
    while (node) {
      x += node.offsetLeft;
      node = node.offsetParent as HTMLElement | null;
    }
    return x;
  };

  const settle = () => {
    for (const el of items()) {
      el.style.transition = 'transform 0.16s ease-out';
      el.style.transform = '';
      el.style.zIndex = '';
      const dot = el.querySelector<HTMLElement>('.dot');
      if (dot) dot.style.transform = '';
    }
    window.setTimeout(() => {
      for (const el of items()) el.style.transition = '';
    }, 200);
  };

  const apply = () => {
    frame = 0;
    if (!active || Number.isNaN(pointerX)) return;
    const list = items();
    if (!list.length) return;

    // Layout geometry first: transforms must not feed back into the maths.
    const center = list.map((el) => layoutX(el) + el.offsetWidth / 2);
    const width = list.map((el) => el.offsetWidth);
    const scale = center.map((c) => {
      const d = Math.abs(pointerX - c) / REACH;
      // cos falloff: flat at the cursor, no corner where the reach ends.
      const w = Math.pow(Math.cos(Math.min(1, d) * Math.PI * 0.5), FALLOFF);
      return 1 + (MAX_SCALE - 1) * w;
    });

    // Growing an icon has to push its neighbours aside, or the row just
    // overlaps itself. Push outward from the cursor, accumulating: the icons
    // nearest the cursor move least, the far ones carry the whole wave.
    let pivot = -1;
    for (let i = 0; i < list.length; i++) if (center[i] <= pointerX) pivot = i;
    const shift = new Array(list.length).fill(0);
    let acc = 0;
    for (let i = pivot; i >= 0; i--) {
      shift[i] = -acc;
      acc += ((scale[i] - 1) * width[i]) / 2;
    }
    acc = 0;
    for (let i = pivot + 1; i < list.length; i++) {
      acc += ((scale[i] - 1) * width[i]) / 2;
      shift[i] = acc;
    }

    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const s = scale[i];
      el.style.transition = '';
      el.style.transform = `translateX(${shift[i].toFixed(2)}px) scale(${s.toFixed(3)})`;
      el.style.zIndex = s > 1.02 ? '2' : '';
      // The running dot is a child, so it would grow with the icon; cancel it.
      const dot = el.querySelector<HTMLElement>('.dot');
      if (dot) dot.style.transform = `translateX(-50%) scale(${(1 / s).toFixed(3)})`;
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };

  const leave = () => {
    if (!active) return;
    active = false;
    settle();
  };

  root.addEventListener(
    'pointermove',
    (e) => {
      const dock = root.querySelector<HTMLElement>('.dock');
      if (!dock) {
        leave();
        return;
      }
      const r = dock.getBoundingClientRect();
      // Start a little above the bar so the curve is already moving by the
      // time the cursor reaches the icons.
      const inside =
        e.clientY >= r.top - 40 && e.clientY <= r.bottom + 10 && e.clientX >= r.left - 80 && e.clientX <= r.right + 80;
      if (!inside) {
        leave();
        return;
      }
      active = true;
      pointerX = e.clientX;
      (window as any).__dockX = pointerX;
      schedule();
    },
    { passive: true },
  );

  root.addEventListener('pointerleave', leave);
  root.addEventListener('pointercancel', leave);
  window.addEventListener('blur', leave);
}
