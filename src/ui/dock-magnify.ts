/**
 * Dock magnification driven by the pointer's horizontal position.
 *
 * The Mac dock does two things at once when the cursor approaches: every icon
 * scales by its own distance to the cursor, and the row *widens* — neighbours
 * are pushed apart, the base grows, and it grows symmetrically because the bar
 * stays centred. Doing the push with `translateX` (the obvious first try)
 * looks almost right and is wrong: transforms don't affect layout, so the base
 * stayed 426px wide while icons were flung outside its edges.
 *
 * So the push is done with horizontal margins, which do affect layout: the bar
 * really gets wider and nothing escapes. Scale is computed from a *baseline*
 * centre that ignores those margins — otherwise every frame would measure the
 * position it had just written, and the hovered icon would jitter.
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

  const apply = () => {
    frame = 0;
    if (!active || Number.isNaN(pointerX)) return;
    // Reordering owns the transforms while a button is being dragged.
    if ((window as any).__dockDragging) return;
    const list = items();
    const dock = list[0]?.parentElement;
    if (!list.length || !dock) return;

    const gap = parseFloat(getComputedStyle(dock).columnGap || '0') || 0;
    const width = list.map((el) => el.offsetWidth);
    const total = width.reduce((a, b) => a + b, 0) + gap * (list.length - 1);

    // Baseline layout: the bar is centred, and its centre does not move when
    // it grows, so deriving positions from the centre is stable frame to
    // frame. Margins written below are deliberately not measured here.
    const box = dock.getBoundingClientRect();
    let cursor = box.left + box.width / 2 - total / 2;
    const centre = width.map((w) => {
      const c = cursor + w / 2;
      cursor += w + gap;
      return c;
    });

    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const d = Math.abs(pointerX - centre[i]) / REACH;
      // cos falloff: flat at the cursor, no corner where the reach ends.
      const w = Math.pow(Math.cos(Math.min(1, d) * Math.PI * 0.5), FALLOFF);
      const scale = 1 + (MAX_SCALE - 1) * w;
      // Growing the icon has to widen its slot, or it hangs over its
      // neighbours and out of the bar.
      const pad = (width[i] * (scale - 1)) / 2;
      el.style.transition = '';
      el.style.marginLeft = `${pad.toFixed(2)}px`;
      el.style.marginRight = `${pad.toFixed(2)}px`;
      el.style.transform = `scale(${scale.toFixed(3)})`;
      el.style.zIndex = scale > 1.02 ? '2' : '';
      // The running dot is a child, so it would grow with the icon; cancel it.
      const dot = el.querySelector<HTMLElement>('.dot');
      if (dot) dot.style.transform = `translateX(-50%) scale(${(1 / scale).toFixed(3)})`;
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(apply);
  };

  const settle = () => {
    for (const el of items()) {
      el.style.transition = 'transform 0.16s ease-out, margin 0.16s ease-out';
      el.style.transform = '';
      el.style.marginLeft = '';
      el.style.marginRight = '';
      el.style.zIndex = '';
      const dot = el.querySelector<HTMLElement>('.dot');
      if (dot) dot.style.transform = '';
    }
    window.setTimeout(() => {
      for (const el of items()) el.style.transition = '';
    }, 220);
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
      schedule();
    },
    { passive: true },
  );

  root.addEventListener('pointerleave', leave);
  root.addEventListener('pointercancel', leave);
  window.addEventListener('blur', leave);
}
