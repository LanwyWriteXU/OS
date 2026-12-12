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

/** Source text → AST. The only thing the interpreter requires of a backend. */
export type FrontEnd = (source: string) => any;

/** Which backend a session should use. `osl` is the semi-bootstrapped mode. */
export type FrontEndKind = 'ts' | 'osl';

/**
 * The host parser. Fast, hand-written, and the trust anchor for bootstrapping:
 * the self-hosted front end is itself started by this one.
 */
export const tsFrontEnd: FrontEnd = (source) => parseProgram(source);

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
