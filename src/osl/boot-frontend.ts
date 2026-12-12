/**
 * The self-hosted OSL front end (bootstrap stage S3).
 *
 * `self/parser.osl` runs on this very interpreter and produces an AST that must
 * be field-for-field identical to the TypeScript one — `pnpm devkit ast` is what
 * keeps that promise honest.
 *
 * ## The bootstrap knot
 *
 * The OSL front end cannot parse itself into existence: building it means
 * running `self/parser.osl`, and running OSL requires an AST, which requires a
 * front end. So the very first parse always comes from TypeScript. We boot the
 * OSL parser once with the host parser, hand its `parse` back as a plain
 * function, and from then on the system can parse OSL with OSL.
 *
 * Nothing here imports `.osl` sources: the caller passes a loader, so the kernel
 * reads the editable copy out of the VFS and an edit to
 * `/usr/share/os/lib/self/parser.osl` is picked up on the next boot.
 */
import { isCallable } from './interp';
import { createSelfRuntime, plainValue } from './self-runtime';
import { withCache, type FrontEnd } from './frontend';

export interface OslFrontEndOptions {
  /** Absolute VFS path of `parser.osl`; its `import "lexer.osl"` resolves here. */
  path: string;
  /** Reads a module by absolute path. Pass the VFS reader. */
  loader: (path: string) => string | null;
  /**
   * Step ceiling for a single parse. The interpreter's default 4M is what
   * `shell.osl` (40k chars) needs almost exactly, so it is not enough here: a
   * slightly larger file would trip the limit mid-parse.
   */
  maxSteps?: number;
  maxDepth?: number;
  /** Progress hook, for reporting a slow parse instead of freezing the window. */
  onTick?: (steps: number, line: number) => void;
}

/**
 * Boots `self/parser.osl` and returns its `parse` as a host-callable function,
 * wrapped in an LRU so repeated parses of the same source are free.
 *
 * The cost is paid once: the lexer and parser modules stay in the interpreter's
 * module table, so later parses only execute `parse(src)`. Measured at
 * ~110 steps/char, a normal app (8–10k chars) lands around 1–3 s — usable, but
 * not on every window open, which is what the cache is for.
 */
export function createOslFrontEnd(opts: OslFrontEndOptions): FrontEnd {
  const source = opts.loader(opts.path);
  if (source === null || source === undefined) {
    throw new Error(`OSL front end unavailable: ${opts.path} not found`);
  }
  const interp = createSelfRuntime({ maxSteps: opts.maxSteps, maxDepth: opts.maxDepth });
  interp.loader = opts.loader;
  if (opts.onTick) interp.onTick = opts.onTick;

  interp.modulePath = opts.path;
  interp.run(source);
  const parse = interp.globals.get('parse');
  if (!isCallable(parse)) {
    throw new Error(`OSL front end: ${opts.path} did not export parse()`);
  }

  return withCache((src: string) => {
    // `run()` resets the step/depth counters but keeps the module table, so the
    // parser stays loaded while each call gets a fresh budget.
    interp.reset();
    // The AST is born as OSL Maps and lists; lower it to plain objects so the
    // host can walk it with ordinary property access.
    return plainValue(interp.call(parse, [src]));
  });
}
