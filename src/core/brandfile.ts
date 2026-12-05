/**
 * Reads brand.osl without running the interpreter.
 *
 * brand.osl is the single source of truth for the system's name and version.
 * OSL apps import it directly; the host side (os-release, motd, terminal
 * commands, notification titles) needs the same values synchronously, before
 * any OSL environment exists, so it parses the handful of `KEY = "value"`
 * lines instead of duplicating them in TypeScript.
 */
export interface BrandInfo {
  NAME: string;
  QUALIFIER: string;
  FULL_NAME: string;
  VERSION: string;
  CODENAME: string;
}

const DEFAULTS: BrandInfo = {
  NAME: 'Oriel',
  QUALIFIER: 'System',
  FULL_NAME: 'Oriel System',
  VERSION: '1.1',
  CODENAME: 'Origin',
};

/** Parses the simple string constants at the top of a brand file. */
export function parseBrand(source: string): BrandInfo {
  const found: Record<string, string> = {};
  for (const line of source.split(/\r?\n/)) {
    const m = /^(?:let\s+)?([A-Z][A-Z0-9_]*)\s*=\s*"([^"]*)"\s*$/.exec(line.trim());
    if (m) found[m[1]] = m[2];
  }
  const out = { ...DEFAULTS };
  for (const key of Object.keys(out) as Array<keyof BrandInfo>) {
    if (found[key]) out[key] = found[key];
  }
  // FULL_NAME is derived in the OSL file; keep it consistent if only the parts
  // were edited by hand.
  if (!found.FULL_NAME) out.FULL_NAME = `${out.NAME} ${out.QUALIFIER}`;
  return out;
}
