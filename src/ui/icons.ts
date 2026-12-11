/**
 * SVG icon registry. All icons are hand-written vector files in
 * src/assets/icons/*.svg — no emoji, no icon fonts, no external requests.
 */
const modules = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ICONS: Record<string, string> = {};

/** Inline SVGs share one document, so gradient/filter ids must be unique. */
function namespaceIds(svg: string, key: string): string {
  const ids = Array.from(svg.matchAll(/id="([^"]+)"/g)).map((m) => m[1]);
  let out = svg;
  for (const id of ids) {
    out = out.split(`id="${id}"`).join(`id="${id}-${key}"`);
    out = out.split(`url(#${id})`).join(`url(#${id}-${key})`);
  }
  return out;
}

for (const [path, content] of Object.entries(modules)) {
  const name = path.split('/').pop()!.replace(/\.svg$/, '');
  ICONS[name] = content;
}

let iconUid = 0;

/**
 * Optional runtime source for icons. The kernel wires this to
 * `/usr/share/icons/<name>.svg` so the icon set is an ordinary, editable part
 * of the file system instead of a build-time constant.
 */
let externalSource: ((name: string) => string | null) | null = null;

export function setIconSource(fn: ((name: string) => string | null) | null) {
  externalSource = fn;
}

/** Every bundled icon, by id — used to seed `/usr/share/icons`. */
export function bundledIcons(): Record<string, string> {
  return ICONS;
}

export function hasIcon(name: string): boolean {
  if (externalSource?.(name)) return true;
  return Object.prototype.hasOwnProperty.call(ICONS, name);
}

const missingIcons = new Set<string>();

export function iconSvg(name: string): string {
  let custom: string | null = null;
  try {
    custom = externalSource?.(name) ?? null;
  } catch {
    custom = null;
  }
  let raw = custom && custom.trim() ? custom : ICONS[name];
  if (!raw) {
    // Falling back to the file icon made a typo look like a deliberate choice
    // (a bell became a document). Say so once, and draw something neutral.
    if (!missingIcons.has(name)) {
      missingIcons.add(name);
      console.warn(`[icons] no such icon: ${name}`);
    }
    raw = ICONS['info'] ?? '';
  }
  return namespaceIds(raw, `v${++iconUid}`);
}

/** Returns an inline <span> wrapper holding the SVG, sized in px. */
export function icon(name: string, size = 18, cls = ''): HTMLElement {
  const el = document.createElement('span');
  el.className = 'ui-icon ' + cls;
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.display = 'inline-flex';
  el.style.flex = 'none';
  el.innerHTML = iconSvg(name);
  const svg = el.firstElementChild as SVGElement | null;
  if (svg) {
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.style.width = '100%';
    svg.style.height = '100%';
  }
  return el;
}

export function setIcon(host: HTMLElement, name: string, size?: number) {
  const fresh = icon(name, size ?? parseInt(host.style.width || '18', 10));
  host.innerHTML = fresh.innerHTML;
}

export function iconNames(): string[] {
  return Object.keys(ICONS).sort();
}

/** Maps a file name to a sensible icon name. */
export function fileIcon(name: string, isDir = false): string {
  if (isDir) return 'folder';
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  switch (ext) {
    case 'osl':
    case 'py':
    case 'js':
    case 'ts':
    case 'json':
    case 'css':
    case 'html':
      return 'code';
    case 'oml':
    case 'xml':
      return 'layers';
    case 'md':
    case 'txt':
    case 'log':
      return 'file-text';
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
      return 'image';
    case 'sh':
      return 'terminal';
    case 'desktop':
      return 'apps';
    default:
      return 'file';
  }
}
