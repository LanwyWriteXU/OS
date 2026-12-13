/**
 * The minimal interpreter that runs the self-hosted OSL front end.
 *
 * `self/lexer.osl` and `self/parser.osl` are ordinary OSL programs, but they
 * must run before the front end they implement exists. That means they are
 * started by the *host* interpreter with a deliberately small standard library:
 * only the pure-computation primitives, nothing shaped like the desktop (no
 * `fs`, `sys`, `ui`, `win`). A bug in the parser should not be able to touch
 * the system it is parsing for.
 *
 * One implementation, two callers: `tools/osl-devkit.ts` uses it to compare the
 * self-hosted front end against the host parser, and `boot-frontend.ts` uses it
 * to build the real front end the kernel runs on. Keeping it in one place is
 * what makes those two numbers mean the same thing.
 *
 * The globals mirror the host interpreter exactly where it matters:
 * `str()` goes through `toStr` (float formatting is `toFixed(10)` then trimmed —
 * a plain `String(v)` diverges and every string comparison fails), `bool()`
 * goes through `truthy`, and `int`/`float` follow the host's parse rules.
 */
import { Interpreter, NativeFunction, NativeObject, type Backend } from './interp';
import { tsFrontEnd } from './frontend';

export interface SelfRuntimeOptions {
  /** Steps before abort. A full-corpus parse is ~25M; a single file is <5M. */
  maxSteps?: number;
  /** Recursion ceiling. See the note below before lowering this. */
  maxDepth?: number;
  /** 执行后端，默认解释执行；'compile' 用它跑同一份源码做对比。 */
  backend?: Backend;
}

/**
 * A host interpreter with the pure-computation subset of the standard library
 * installed and no module loader. The caller attaches `loader` — the devkit maps
 * paths back to the repo, the kernel maps them to the VFS.
 *
 * `maxDepth` defaults high on purpose. The real limit is the host JS stack
 * (~1800 frames before a bare `RangeError`), and OSL-level recursion during a
 * parse is shallow because the parser uses precedence climbing rather than a
 * chain of descent functions. A low OSL ceiling would abort a legitimate deep
 * parse with a clean-looking error while the actual danger (a host stack
 * overflow) is what needs guarding. Callers that know their stack budget can
 * pass a smaller value.
 */
export function createSelfRuntime(opts: SelfRuntimeOptions = {}): Interpreter {
  const i = new Interpreter(
    {},
    {
      // Pinned to the host parser, always. This interpreter exists to *build*
      // the OSL front end; letting it pick up the session's choice would make
      // the OSL parser parse itself into existence, which is the bootstrap knot
      // this whole arrangement exists to avoid.
      frontEnd: tsFrontEnd,
      backend: opts.backend,
      maxSteps: opts.maxSteps ?? 200_000_000,
      maxDepth: opts.maxDepth ?? 100_000,
      tickEvery: 200_000,
    },
  );
  // Parsing must never write to the UI; the devkit and the kernel both treat
  // print as a no-op except where they explicitly route it.
  i.print = () => null;

  const define = (name: string, fn: (...a: any[]) => any) => i.define(name, new NativeFunction(name, fn));

  define('print', () => null);
  define('len', (v: any) =>
    typeof v === 'string' ? v.length : Array.isArray(v) ? v.length : (v?.size ?? 0),
  );
  // toStr, not String: the host formats floats as toFixed(10)-then-trim, and the
  // whole AST comparison depends on matching that byte for byte.
  define('str', (v: any) => i.toStr(v));
  define('bool', (v: any) => i.truthy(v));
  define('int', (v: any) => parseInt(String(v), 10) || 0);
  define('float', (v: any) => parseFloat(String(v)) || 0);
  define('ord', (s: any) => String(s).charCodeAt(0));
  define('chr', (n: any) => String.fromCharCode(Number(n)));
  define('abs', Math.abs);
  define('round', Math.round);
  define('min', (...a: any[]) => Math.min(...a.map(Number)));
  define('max', (...a: any[]) => Math.max(...a.map(Number)));
  define('sum', (a: any[]) => (Array.isArray(a) ? a.reduce((x, y) => x + Number(y), 0) : 0));
  define('sorted', (v: any) => (Array.isArray(v) ? [...v].sort() : []));
  define('range', (a: any, b?: any) => {
    const s = b === undefined ? 0 : Number(a) || 0;
    const e = b === undefined ? Number(a) || 0 : Number(b) || 0;
    return Array.from({ length: Math.max(0, e - s) }, (_, k) => s + k);
  });
  define('typeof', (v: any) =>
    v === null || v === undefined ? 'null' : Array.isArray(v) ? 'list' : typeof v,
  );

  i.define(
    'math',
    new NativeObject('math', {
      min: Math.min,
      max: Math.max,
      floor: Math.floor,
      ceil: Math.ceil,
      abs: Math.abs,
      round: Math.round,
      sqrt: Math.sqrt,
    }),
  );
  return i;
}

/** Loads a module and returns one exported function, bootstrapping the runtime. */
export function loadSelfFunction(
  interp: Interpreter,
  source: string,
  modulePath: string,
  fnName: string,
): any {
  interp.modulePath = modulePath;
  interp.run(source);
  return interp.globals.get(fnName);
}

/**
 * Converts a value built inside OSL into plain JS data.
 *
 * This is not cosmetic. OSL dictionaries are JS `Map`s and lists are arrays of
 * host values, but the host interpreter reads AST nodes with plain property
 * access (`node.type`, `node.body`). A `Map` has no `.type`, so an AST that was
 * born in OSL has to be lowered to ordinary objects before the host can walk it.
 * The round trip is cheap (a few ms for the whole corpus) and lossless — the
 * key order survives because `Map` preserves insertion order.
 */
export function plainValue(v: any): any {
  if (v instanceof Map) {
    const out: Record<string, any> = {};
    for (const [k, val] of v) out[String(k)] = plainValue(val);
    return out;
  }
  if (Array.isArray(v)) return v.map(plainValue);
  return v;
}
