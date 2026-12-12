/**
 * Host source mirror.
 *
 * The desktop runs on two languages of its own (OSL and OML), but the
 * interpreter, renderer, VFS and window manager are TypeScript compiled into
 * the bundle. Those files never reach the file system, so Files cannot show
 * them and the claim "the system's own source is browsable" stops at the OSL
 * layer — the reader can see what the desktop is written *in*, but not what
 * runs it.
 *
 * This module mirrors `src/` into `/usr/src` at boot. The mirror is a snapshot
 * of the repository, not a live copy: editing `/usr/src/osl/interp.ts` changes
 * nothing at runtime, exactly like editing `/usr/src/linux-source-x.y` on a
 * real system. You have to rebuild. The parts that *do* take effect on a
 * refresh — the shell, the apps, the icons, the language catalogues — live in
 * `/usr/share/` and are installed by the kernel itself.
 *
 * Every mirrored file goes through the manifest, so an untouched mirror is
 * refreshed when the bundle moves forward and a hand-edited one is preserved,
 * with the same trim/keep rules the rest of the system sources use.
 */

/**
 * The bundle knows every source file at build time. Glob with `?raw` so the
 * text arrives as a string instead of a module, and `eager` so the map is
 * populated synchronously — the kernel seeds the VFS during boot and has no
 * place to await.
 *
 * `.md` and `.json` are deliberately absent: the language reference already
 * ships in `/usr/share/doc`, and translation catalogues in `/usr/share/i18n`.
 * Mirroring them again would only create a second, silently stale copy.
 */
const RAW: Record<string, string> = import.meta.glob('/src/**/*.{ts,css,osl,oml}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export interface SourceFile {
  /** Absolute path inside the mirror, e.g. `/usr/src/osl/interp.ts`. */
  path: string;
  content: string;
}

/**
 * Every mirrored file, sorted by path so directory creation and the visible
 * ordering in Files are both stable across builds.
 */
export function hostSources(): SourceFile[] {
  const out: SourceFile[] = [];
  for (const [key, content] of Object.entries(RAW)) {
    // Keys look like `/src/osl/interp.ts`; the `/src` prefix is the repo root.
    const rel = key.replace(/^\/src\//, '');
    out.push({ path: `/usr/src/${rel}`, content });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Directories the mirror needs, derived from the file list, shallowest first. */
export function hostSourceDirs(files: SourceFile[]): string[] {
  const dirs = new Set<string>();
  for (const file of files) {
    const cut = file.path.lastIndexOf('/');
    if (cut > 0) dirs.add(file.path.slice(0, cut));
  }
  // Sorting alone is not enough (`/usr/src/a/b` sorts before `/usr/src/a`);
  // order by segment count so a parent always precedes its children.
  return [...dirs].sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1));
}

/**
 * The note that sits next to the mirror. It has to answer the one question a
 * reader will have within ten seconds: "I edited this, why did nothing happen?"
 */
export const HOST_SOURCE_README = `# Host sources

This is a snapshot of \`src/\` taken when the bundle was built. It is here so
the whole system can be read from inside the system, including the parts that
are not written in OSL or OML.

## What this is

| Folder | What it holds |
| --- | --- |
| \`osl/\` | The OSL language: lexer, parser, interpreter, builtins |
| \`osl/self/\` | The OSL front end written in OSL itself (bootstrapping) — see below |
| \`oml/\` | The OML renderer: parser, widgets, overlays |
| \`core/\` | The kernel: file system, window manager, manifest, settings |
| \`ui/\` | Highlighting, icons, dock and taskbar pointer handling |
| \`styles/\` | Every stylesheet the window manager injects at build time |
| \`i18n/\` | Translation loading |
| \`apps/\`, \`system/\`, \`shell/\` | Mirrors; the running copies live in \`/usr/share\` |

## What this is not

**Editing a file here changes nothing at runtime.** TypeScript and CSS are
compiled into the bundle before the system starts; there is no compiler inside
the OS. This is the same deal as \`/usr/src\` on a real system — source is kept
for reading, not for hot-patching.

To change what the desktop actually does, edit the running copy:

- \`/usr/share/os/shell.oml\` and \`shell.osl\` — the desktop, taskbar, dock
- \`/usr/share/apps/<id>/\` — one folder per application
- \`/usr/share/os/lib/self/\` — \`lexer.osl\` and \`parser.osl\`, **the runnable
  copies** of \`osl/self/\` here. Switch the parse backend with
  \`sys.setFrontEnd("osl")\`; the kernel boots these, so an edit takes effect on
  the next switch (or the next boot)
- \`/usr/share/icons/*.svg\` — every icon
- \`/usr/share/i18n/*.json\` — UI translations

Those take effect on refresh, and the manifest in \`/etc/system-manifest.json\`
protects your edits across upgrades.

One exception worth knowing: \`osl/self/\` is the only folder here that also has
a live copy, because it is the one part of \`src/\` the kernel can execute. Edit
\`/usr/share/os/lib/self/\` for behaviour; this mirror keeps the same text for
reading alongside the rest of the sources.

## Upgrading

Files here are installed through the same manifest as everything else. A file
you never touched is refreshed when the bundle changes; a file you edited is
left alone and marked as modified. Delete a file to get the shipped copy back.
`;
