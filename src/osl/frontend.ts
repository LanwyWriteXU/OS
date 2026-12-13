/**
 * Front end contract and AST cache (bootstrap stage S3).
 *
 * The interpreter needs one thing from the language implementation: source
 * text in, AST out. That is the whole contract. Everything downstream —
 * `execBlock`, `eval`, modules, errors — reads the AST and does not care who
 * produced it.
 *
 * This module holds the part that must stay dependency-free: the `FrontEnd`
 * type, the host parser as the default implementation, and the cache. Building
 * the OSL-backed front end needs an interpreter (`Interpreter` itself depends
 * on this module), so that lives in `boot-frontend.ts` to keep the import graph
 * acyclic.
 */
import { parseProgram } from './parser';
import type { Backend } from './interp';

/** Source text → AST. The only thing the interpreter requires of a backend. */
export type FrontEnd = (source: string) => any;

/** Which backend a session should use. `osl` is the semi-bootstrapped mode. */
export type FrontEndKind = 'ts' | 'osl';

/**
 * The host parser. Fast, hand-written, and the trust anchor for bootstrapping:
 * the self-hosted front end is itself started by this one.
 */
export const tsFrontEnd: FrontEnd = (source) => parseProgram(source);

/* -------------------------------------------------------- session choice */

/**
 * Which backend new interpreters should use.
 *
 * Session-level rather than per-interpreter because the kernel builds
 * interpreters in several places (each window, overlays, the terminal) and all
 * of them must agree — a window parsed by one backend and its dialogs by another
 * is not a state worth supporting.
 *
 * `osl` is opt-in. The OSL parser is 100–300× slower than the host one, so
 * making it the default would turn every window open into a multi-second wait.
 */
let activeKind: FrontEndKind = 'ts';
let oslBackend: FrontEnd | null = null;

/**
 * The backend a new interpreter should parse with. Falls back to the host
 * parser whenever the OSL one has not been built yet — a half-switched session
 * must still run.
 */
export function currentFrontEnd(): FrontEnd {
  return activeKind === 'osl' && oslBackend ? oslBackend : tsFrontEnd;
}

/** What the session is currently set to (not what `currentFrontEnd()` returned). */
export function frontEndKind(): FrontEndKind {
  return activeKind;
}

/** Installs a built OSL front end. Called once, by whoever bootstraps it. */
export function registerOslFrontEnd(fe: FrontEnd): void {
  oslBackend = fe;
}

/** Switches the session; `osl` silently degrades until a backend is registered. */
export function setFrontEndKind(kind: FrontEndKind): FrontEndKind {
  activeKind = kind === 'osl' && !oslBackend ? 'ts' : kind;
  return activeKind;
}

/* -------------------------------------------------------- execution backend */

/**
 * 执行后端的会话开关。默认 'interp'：逐节点解释，行为是基准。
 * 'compile' 用 compiler.ts 生成的 JS 跑，快几倍，但需要编译器先注册。
 *
 * 和 frontEnd 一样是会话级的：一个窗口用编译、它的对话框用解释，
 * 这种一半一半的状态不值得支持。
 */
let activeBackend: Backend = 'interp';
let compilerFactory: ((interp: any) => ((ast: any) => (env: any) => any) | null) | null = null;

/** 由 compiler.ts 在加载时注册；不注册就永远只有解释执行。 */
export function registerCompiler(factory: (interp: any) => (ast: any) => (env: any) => any): void {
  compilerFactory = factory;
}

/** 当前会话想用哪个后端（不代表真的装上了编译器）。 */
export function backendKind(): Backend {
  return activeBackend;
}

export function setBackendKind(kind: Backend): Backend {
  activeBackend = kind === 'compile' && !compilerFactory ? 'interp' : kind;
  return activeBackend;
}

/** 给一个解释器装编译器；后端不是 'compile' 或没有工厂时返回 null。 */
export function makeCompiler(
  interp: any,
  kind: Backend = activeBackend,
): ((ast: any) => (env: any) => any) | null {
  if (kind !== 'compile' || !compilerFactory) return null;
  return compilerFactory(interp);
}

/* ------------------------------------------------------------- AST cache */

/**
 * Parsing is pure: same source, same AST. The interpreter is careful never to
 * mutate AST nodes while executing (`execBlock` only reads), so caching by
 * source text is safe — and it matters, because `run()` is called once per
 * window with the same app source every time.
 *
 * Keyed by front end via WeakMap so a TS parse and an OSL parse of identical
 * text never collide. Bounded, oldest-first.
 */
const AST_CACHE_LIMIT = 96;
const caches = new WeakMap<FrontEnd, Map<string, any>>();

function cacheFor(frontEnd: FrontEnd): Map<string, any> {
  let cache = caches.get(frontEnd);
  if (!cache) {
    cache = new Map();
    caches.set(frontEnd, cache);
  }
  return cache;
}

/** Least-recently-used insert, touching an existing hit. */
function remember(cache: Map<string, any>, source: string, ast: any) {
  cache.delete(source);
  cache.set(source, ast);
  if (cache.size > AST_CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

/**
 * Parses through a per-front-end cache. The interpreter calls this, so the cache
 * is shared by every `Interpreter` instance using the same backend — which is
 * the point: each window builds a fresh interpreter, and without this every
 * window would re-parse its own source.
 */
export function parseCached(frontEnd: FrontEnd, source: string): any {
  const cache = cacheFor(frontEnd);
  const hit = cache.get(source);
  if (hit !== undefined) {
    remember(cache, source, hit);
    return hit;
  }
  const ast = frontEnd(source);
  remember(cache, source, ast);
  return ast;
}

/**
 * Wraps a raw front end in its own LRU. Used by `createOslFrontEnd`, where a
 * parse is measured in hundreds of milliseconds and the caller may invoke the
 * function directly instead of going through an interpreter.
 */
export function withCache(raw: FrontEnd): FrontEnd {
  const cache = new Map<string, any>();
  const wrapped: FrontEnd = (source) => {
    const hit = cache.get(source);
    if (hit !== undefined) {
      remember(cache, source, hit);
      return hit;
    }
    const ast = raw(source);
    remember(cache, source, ast);
    return ast;
  };
  caches.set(wrapped, cache);
  return wrapped;
}

/** Cache statistics, for the IDE's front-end panel. */
export function astCacheStats(frontEnd: FrontEnd): { entries: number; limit: number } {
  return { entries: caches.get(frontEnd)?.size ?? 0, limit: AST_CACHE_LIMIT };
}
