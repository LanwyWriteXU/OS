/**
 * The user stylesheet.
 *
 * The four system stylesheets (`base`, `shell`, `apps`, `terminal`) are baked
 * into the bundle and injected at build time — see `/usr/src/styles`. That is
 * right for the system's own look, and wrong as the only option: it means the
 * desktop can be re-laid-out in OML but its appearance is closed to the one
 * person who owns the machine.
 *
 * This gives that person a fifth sheet, loaded from `/usr/share/user.css` and
 * appended after everything else. Anything it declares wins on equal
 * specificity, so overrides need no `!important` and no edits to system files.
 *
 * ## Why not `@layer`
 *
 * Cascade layers would be the tidier answer: `@layer system` for the shipped
 * rules, `@layer user` for these. But this build of Chromium predates
 * `color-mix` (see the alpha ramps in `base.css`), so it may well predate
 * `@layer` too, which landed later. Injection order gets the same outcome on
 * any browser, so that is what this uses.
 *
 * ## Why a broken sheet is survivable
 *
 * CSS fails by rule, not by file: a malformed declaration is dropped and the
 * rest of the sheet still applies. An unclosed brace swallows what follows it,
 * which can look dramatic, but the system sheet underneath is untouched — the
 * desktop still renders, just without the user's additions. There is nothing
 * here that can white-screen the shell, which is why no validation gate is
 * needed before letting someone write arbitrary rules.
 */

const STYLE_ID = 'oriel-user-style';

/** Where the editable sheet lives. Same folder as the other system sources. */
export const USER_CSS_PATH = '/usr/share/user.css';

/** Reads a file from the VFS, returning null when it does not exist. */
export type SourceReader = (path: string) => string | null;

/**
 * Injects (or refreshes, or removes) the user sheet.
 *
 * Idempotent and cheap enough to call on every VFS change: the only DOM work is
 * a lookup and a text comparison, and the style element is reused. Deleting
 * `/usr/share/user.css` removes the element, so "undo" is just deleting a file.
 */
export function applyUserCss(read: SourceReader): void {
  const existing = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  const text = read(USER_CSS_PATH);

  if (text === null || text === undefined) {
    existing?.remove();
    return;
  }

  const el = existing ?? document.createElement('style');
  if (!existing) {
    el.id = STYLE_ID;
    el.setAttribute('data-oriel', 'user');
  }
  if (el.textContent === text) {
    // Same text: keep it where it is rather than re-appending (which would cost
    // a style recalculation on every file write anywhere in the system).
    if (!existing) document.head.appendChild(el);
    return;
  }
  el.textContent = text;
  // Append (or re-append) so the sheet sits after every shipped stylesheet.
  // `appendChild` on an existing node moves it, which is exactly what is wanted.
  document.head.appendChild(el);
}

/**
 * The starting content of `/usr/share/user.css`.
 *
 * It is written as a real stylesheet rather than a comment-only placeholder:
 * opening the file and seeing nothing but instructions reads like an empty
 * config, and the fastest way to understand an override sheet is to see one
 * take effect. Every rule here is inert until uncommented.
 */
export const USER_CSS_TEMPLATE = `/* /usr/share/user.css — your stylesheet.
 *
 * Loaded after every system stylesheet, so anything written here wins on equal
 * specificity. No !important needed. Save, and the desktop repaints: this file
 * is watched, so there is no reload step.
 *
 * Design tokens are the cheap way in — they are plain CSS variables on :root
 * and body[data-theme]:
 *
 *     --bg --surface --surface-2 --surface-3   background layers
 *     --text --muted                            text
 *     --border --border-strong                  edges
 *     --hover --active                          interaction states
 *     --accent --accent-2                       accent (also in Settings)
 *     --radius --radius-sm --shadow --font --mono
 *
 * Uncomment to try. Delete this file to go back to stock.
 */

/*
:root {
  --radius: 2px;
  --radius-sm: 2px;
}

body[data-theme="dark"] {
  --accent: #ff9f45;
}

.window {
  border: 1px solid var(--border-strong);
}
*/
`;
