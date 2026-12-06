/**
 * Window geometry lives in the app's own OML: the `<Window>` element carries
 * `width`, `height`, `min-width` and `min-height`, so the size of an app is
 * part of the app, not of the kernel's registry.
 *
 * The registry only knows ids, names and icons; /etc/apps.json can still
 * override a size for an individual install (user data beats shipped data).
 */
import { parseOmlCached, type OElement, type ONode } from '../oml/parser';

export interface WindowSpec {
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
}

function positive(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(String(value).trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

/** Reads the geometry declared by the root `<Window>` of an OML document. */
export function readWindowSpec(source: string): WindowSpec {
  let root: OElement;
  try {
    root = parseOmlCached(source);
  } catch {
    // A broken document must not stop the window from opening: fall back to
    // the kernel defaults and let the mount step report the parse error.
    return {};
  }
  const win = root.tag === 'Window' ? root : (root.children.find((c: ONode) => 'tag' in c && c.tag === 'Window') as OElement | undefined);
  if (!win) return {};
  return {
    width: positive(win.attrs.width),
    height: positive(win.attrs.height),
    minWidth: positive(win.attrs['min-width']),
    minHeight: positive(win.attrs['min-height']),
  };
}
