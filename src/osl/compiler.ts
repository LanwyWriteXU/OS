/**
 * C1 — 编译后端：把 AST 生成 JS 源码，用 `new Function` 跑。
 *
 * 做法是最保守的那一种：变量全部留在 env 对象里，不做静态提升。
 * 语义和解释器逐条对齐（差分测试见 tests/compiler.ts），换来的速度
 * 来自 V8 能内联这些直白的 JS 语句。
 *
 * 运行时库不重写：值比较、属性访问、调用、类型转换全部复用
 * `Interpreter` 的方法，两边只有一份实现。
 */
import {
  Env,
  Interpreter,
  NativeObject,
  OslClass,
  OslError,
  OslErrorValue,
  OslFunction,
  ReturnSignal,
  BreakSignal,
  ContinueSignal,
  ThrownSignal,
} from './interp';
import { parseExpressionSource } from './parser';
import { registerCompiler } from './frontend';

export type CompiledFn = (env: Env) => any;

/** 绑在一个解释器上的编译器：AST 进，可执行函数出，按 AST 对象缓存。 */
export function compileFor(interp: Interpreter): (ast: any) => CompiledFn {
  const rt = new Runtime(interp);
  const cache = new WeakMap<any, CompiledFn>();
  return (ast: any) => {
    const hit = cache.get(ast);
    if (hit) return hit;
    const fn = new Builder(rt).build(ast);
    cache.set(ast, fn);
    return fn;
  };
}

/**
 * 让会话可以切到编译后端；不影响已经建好的解释器。
 *
 * 显式调用，不靠 import 副作用——打包器会把没人引用的模块整段摇掉。
 */
export function installCompiler(): void {
  registerCompiler(compileFor);
}

/* ------------------------------------------------------------- 运行时 */

/**
 * 生成代码只认这几个方法。名字短是因为它们出现在每一行里。
 */
class Runtime {
  constructor(private i: Interpreter) {}

  step(line: number) {
    this.i.access(line);
  }
  t(v: any) {
    return this.i.truthy(v);
  }
  num(v: any, line: number) {
    return this.i.num(v, line);
  }
  str(v: any) {
    return this.i.toStr(v);
  }
  binop(op: string, l: any, r: any, line: number) {
    return this.i.binop(op, l, r, line);
  }
  member(obj: any, name: string) {
    return this.i.getMember(obj, name);
  }
  setMember(obj: any, name: string, v: any) {
    this.i.setMember(obj, name, v);
  }
  index(obj: any, key: any) {
    return this.i.getIndex(obj, key);
  }
  setIndex(obj: any, key: any, v: any) {
    this.i.setIndex(obj, key, v);
  }
  call(fn: any, args: any[], self: any, line: number) {
    return this.i.call(fn, args, self, line);
  }
  dict(pairs: Array<[any, any]>) {
    return new Map(pairs);
  }
  /** 列表、字符串、dict、原生对象的切片。 */
  slice(obj: any, a: any, b: any, line: number) {
    const start = a === null ? 0 : this.i.num(a, line);
    const end = b === null ? null : this.i.num(b, line);
    if (Array.isArray(obj)) return obj.slice(start, end ?? obj.length);
    if (typeof obj === 'string') return obj.slice(start, end ?? obj.length);
    throw new OslError('Only lists and strings can be sliced', line);
  }
  /** `for` 的迭代序列：单变量走值，双变量走键值对。 */
  pairs(src: any, two: boolean): Array<[any, any]> {
    if (two) {
      if (src instanceof Map) return [...src.entries()];
      return this.i.iterable(src).map((it: any) => {
        const p = this.i.iterable(it);
        return [p[0] ?? null, p[1] ?? null] as [any, any];
      });
    }
    return this.i.iterable(src).map((it: any) => [it, null] as [any, any]);
  }
  fn(name: string, closure: Env, params: string[], defaults: any[], code: CompiledFn) {
    const f = new OslFunction(name, params, defaults, [], closure);
    f.code = code;
    return f;
  }
  cls(env: Env, name: string, parent: string | null, methods: Record<string, OslFunction>, line: number) {
    const cls = new OslClass(name);
    if (parent) {
      const p = env.get(parent);
      if (!(p instanceof OslClass)) throw new OslError(`'${parent}' is not a class`, line);
      cls.parent = p;
    }
    for (const key of Object.keys(methods)) cls.methods.set(key, methods[key]);
    env.define(name, cls);
    return cls;
  }
  import(env: Env, path: string, alias: string | null) {
    const modEnv = this.i.loadModule(path);
    const name = alias ?? basename(path).replace(/\.[^.]+$/, '');
    env.define(name, new NativeObject(name, Object.fromEntries(modEnv.vars)));
  }
  from(env: Env, path: string, names: Array<[string, string | null]>, line: number) {
    const modEnv = this.i.loadModule(path);
    for (const [name, alias] of names) {
      if (!modEnv.vars.has(name)) {
        throw new OslError(`Module '${path}' has no export named '${name}'`, line);
      }
      env.define(alias ?? name, modEnv.vars.get(name));
    }
  }
  thrown(v: any) {
    return new ThrownSignal(v);
  }
  /** `except e` 拿到的东西：throw 的值原样，其余转成错误对象。 */
  caught(e: any) {
    return e instanceof ThrownSignal ? e.value : this.i.toErrorValue(e);
  }
  /** return / break / continue 不走异常，编译后是原生跳转，这里只留个保险。 */
  ctrl(e: any) {
    return e instanceof ReturnSignal || e instanceof BreakSignal || e instanceof ContinueSignal;
  }
  raise(v: any, line: number) {
    if (v instanceof OslErrorValue) return v;
    const msg = this.i.toStr(v);
    const typed = /^(\w+):\s*([\s\S]*)$/.exec(msg);
    return new OslErrorValue(typed ? typed[1] : 'Error', typed ? typed[2] : msg, line, this.i.frames());
  }
}

/* ------------------------------------------------------------- 生成器 */

const q = (s: string) => JSON.stringify(s);

class Builder {
  /** 每个函数体一份临时变量计数，最后统一 `var __tN` 声明。 */
  private scopes: number[] = [];
  private consts: any[] = [];

  constructor(private rt: Runtime) {}

  build(ast: any): CompiledFn {
    this.scopes = [0];
    this.consts = [];
    const body = this.stmts(ast.body ?? []);
    const src = `return function(__env){\n${this.hoist()}\n${body}\n};`;
    try {
      return new Function('__rt', '__c', src)(this.rt, this.consts);
    } catch (e: any) {
      throw new OslError(`编译失败：${e.message}`);
    }
  }

  /* ---------------------------------------------------------- 工具 */

  private tmp(): string {
    const top = this.scopes.length - 1;
    return `__t${this.scopes[top]++}`;
  }

  /** 当前作用域用到的临时变量声明。 */
  private hoist(): string {
    const n = this.scopes[this.scopes.length - 1];
    if (!n) return '';
    const names: string[] = [];
    for (let k = 0; k < n; k++) names.push(`__t${k}`);
    return `var ${names.join(', ')};`;
  }

  /** 生成一个函数体：自带临时变量声明，闭包捕获外层 `__env`。 */
  private func(body: () => string): string {
    this.scopes.push(0);
    const code = body();
    const decl = this.hoist();
    this.scopes.pop();
    return `function(__env){\n${decl}\n${code}\n}`;
  }

  /** 默认参数是运行时在被调用方环境里求值的，只能带 AST 过去。 */
  private constOf(node: any): string {
    if (!node) return 'null';
    this.consts.push(node);
    return `__c[${this.consts.length - 1}]`;
  }

  private params(list: any[]): string {
    return `[${list.map((p: any) => q(typeof p === 'string' ? p : p.name)).join(', ')}]`;
  }

  private defaults(list: any[]): string {
    return `[${list.map((d: any) => this.constOf(d ?? null)).join(', ')}]`;
  }

  /* -------------------------------------------------------- 语句 */

  stmts(list: any[]): string {
    return list.map((s) => this.stmt(s)).join('\n');
  }

  stmt(n: any): string {
    const L = n.line ?? 0;
    const step = `__rt.step(${L});`;

    switch (n.type) {
      case 'Program':
        return this.stmts(n.body);

      case 'VarDecl': {
        const define = n.kind === 'const' ? 'defineConst' : 'define';
        return `${step} __env.${define}(${q(n.name)}, ${this.expr(n.value)});`;
      }

      case 'Assign':
        return `${step} ${this.assign(n)}`;

      case 'Import':
        return `${step} __rt.import(__env, ${q(n.path)}, ${n.alias ? q(n.alias) : 'null'});`;

      case 'FromImport': {
        const names = n.names.map((it: any) => `[${q(it.name)}, ${it.alias ? q(it.alias) : 'null'}]`);
        return `${step} __rt.from(__env, ${q(n.path)}, [${names.join(', ')}], ${L});`;
      }

      case 'FuncDecl': {
        const fn = this.func(() => this.stmts(n.body));
        return (
          `${step} __env.define(${q(n.name)}, ` +
          `__rt.fn(${q(n.name)}, __env, ${this.params(n.params)}, ${this.defaults(n.params.map((p: any) => p.def))}, ${fn}));`
        );
      }

      case 'ClassDecl': {
        const methods = n.methods.map((m: any) => {
          const fn = this.func(() => this.stmts(m.body));
          const defs = this.defaults(m.params.map((p: any) => p.def));
          return `${q(m.name)}: __rt.fn(${q(m.name)}, __env, ${this.params(m.params)}, ${defs}, ${fn})`;
        });
        const parent = n.parent ? q(n.parent) : 'null';
        return `${step} __rt.cls(__env, ${q(n.name)}, ${parent}, {${methods.join(', ')}}, ${L});`;
      }

      case 'If': {
        const parts = n.branches.map(
          (b: any, k: number) => `${k ? 'else if' : 'if'} (__rt.t(${this.expr(b.cond)})) { ${this.stmts(b.body)} }`,
        );
        const tail = n.orelse ? ` else { ${this.stmts(n.orelse)} }` : '';
        return `${step} ${parts.join(' ')}${tail}`;
      }

      case 'While':
        return `${step} while (__rt.t(${this.expr(n.cond)})) { ${this.stmts(n.body)} }`;

      case 'For': {
        const src = this.tmp();
        const rows = this.tmp();
        const k = this.tmp();
        const bind = n.name2
          ? `__env.define(${q(n.name)}, ${rows}[${k}][0]); __env.define(${q(n.name2)}, ${rows}[${k}][1]);`
          : `__env.define(${q(n.name)}, ${rows}[${k}][0]);`;
        return (
          `${step} { ${src} = ${this.expr(n.iter)}; ${rows} = __rt.pairs(${src}, ${n.name2 ? 'true' : 'false'});` +
          ` for (${k} = 0; ${k} < ${rows}.length; ${k}++) { ${bind} ${this.stmts(n.body)} } }`
        );
      }

      case 'Return':
        return `${step} return ${n.value ? this.expr(n.value) : 'null'};`;

      case 'Break':
        return `${step} break;`;

      case 'Continue':
        return `${step} continue;`;

      case 'Pass':
        return step;

      case 'Throw':
        return `${step} throw __rt.thrown(${this.expr(n.value)});`;

      case 'Raise':
        return `${step} throw __rt.raise(${this.expr(n.value)}, ${L});`;

      case 'Try': {
        const body = this.stmts(n.body);
        const fin = n.finallyBody ? ` finally { ${this.stmts(n.finallyBody)} }` : '';
        if (!n.catchBody) return `${step} try { ${body} }${fin}`;
        const e = this.tmp();
        const handler =
          `catch (${e}) { if (__rt.ctrl(${e})) throw ${e};` +
          ` __env.define(${q(n.catchName)}, __rt.caught(${e})); ${this.stmts(n.catchBody)} }`;
        return `${step} try { ${body} } ${handler}${fin}`;
      }

      case 'ExprStmt':
        return `${step} ${this.expr(n.expr)};`;
    }
    throw new OslError(`Unknown statement '${n.type}'`, n.line);
  }

  /** 赋值：先求目标，再求值，顺序和 `resolveRef` 一致。 */
  private assign(n: any): string {
    const t = n.target;
    const op = n.op === '=' ? null : n.op.slice(0, -1);
    const L = n.line ?? 0;
    const value = this.expr(n.value);

    if (t.type === 'Name') {
      if (!op) return `__env.assign(${q(t.name)}, ${value});`;
      const v = this.tmp();
      return (
        `{ ${v} = ${value};` +
        ` __env.assign(${q(t.name)}, __rt.binop(${q(op)}, __env.get(${q(t.name)}), ${v}, ${L})); }`
      );
    }

    if (t.type === 'Member') {
      const obj = this.tmp();
      if (!op) return `{ ${obj} = ${this.expr(t.obj)}; __rt.setMember(${obj}, ${q(t.name)}, ${value}); }`;
      const v = this.tmp();
      return (
        `{ ${obj} = ${this.expr(t.obj)}; ${v} = ${value};` +
        ` __rt.setMember(${obj}, ${q(t.name)}, __rt.binop(${q(op)}, __rt.member(${obj}, ${q(t.name)}), ${v}, ${L})); }`
      );
    }

    if (t.type === 'Index') {
      const obj = this.tmp();
      const key = this.tmp();
      const head = `{ ${obj} = ${this.expr(t.obj)}; ${key} = ${this.expr(t.index)};`;
      if (!op) return `${head} __rt.setIndex(${obj}, ${key}, ${value}); }`;
      const v = this.tmp();
      return (
        `${head} ${v} = ${value};` +
        ` __rt.setIndex(${obj}, ${key}, __rt.binop(${q(op)}, __rt.index(${obj}, ${key}), ${v}, ${L})); }`
      );
    }

    throw new OslError('Invalid assignment target', t.line);
  }

  /* -------------------------------------------------------- 表达式 */

  expr(n: any): string {
    switch (n.type) {
      case 'Num':
        return numLit(n.value);
      case 'Str':
        return n.f ? this.template(n.value) : q(n.value);
      case 'Bool':
        return n.value ? 'true' : 'false';
      case 'None':
        return 'null';
      case 'Name':
        return `__env.get(${q(n.name)})`;

      case 'List':
        return `[${n.items.map((it: any) => this.expr(it)).join(', ')}]`;

      case 'Dict': {
        const pairs = n.pairs.map((p: any) => `[${this.expr(p.k)}, ${this.expr(p.v)}]`);
        return `__rt.dict([${pairs.join(', ')}])`;
      }

      case 'Lambda': {
        const body = this.func(() => `return ${this.expr(n.body)};`);
        return `__rt.fn('<lambda>', __env, ${this.params(n.params)}, ${this.defaults(n.defaults ?? n.params.map(() => null))}, ${body})`;
      }

      case 'LambdaBlock': {
        const body = this.func(() => `${this.stmts(n.body)}\nreturn null;`);
        return `__rt.fn('<lambda>', __env, ${this.params(n.params)}, ${this.defaults(n.defaults ?? n.params.map(() => null))}, ${body})`;
      }

      case 'Unary': {
        const L = n.line ?? 0;
        if (n.op === 'not') return `(!__rt.t(${this.expr(n.arg)}))`;
        const sign = n.op === '-' ? '-' : '';
        return `(${sign}__rt.num(${this.expr(n.arg)}, ${L}))`;
      }

      case 'Ternary':
        return `(__rt.t(${this.expr(n.cond)}) ? ${this.expr(n.a)} : ${this.expr(n.b)})`;

      case 'Bin': {
        if (n.op === 'and' || n.op === 'or') {
          const v = this.tmp();
          const l = `(${v} = ${this.expr(n.l)})`;
          return n.op === 'and'
            ? `(__rt.t(${l}) ? ${this.expr(n.r)} : ${v})`
            : `(__rt.t(${l}) ? ${v} : ${this.expr(n.r)})`;
        }
        const L = n.line ?? 0;
        return `__rt.binop(${q(n.op)}, ${this.expr(n.l)}, ${this.expr(n.r)}, ${L})`;
      }

      case 'Call': {
        const L = n.line ?? 0;
        const args = `[${n.args.map((a: any) => this.expr(a)).join(', ')}]`;
        if (n.callee.type === 'Member') {
          // 对象只求一次：`f().x()` 里的 f() 不能跑两遍
          const obj = this.tmp();
          const head = `(${obj} = ${this.expr(n.callee.obj)})`;
          return `(${head}, __rt.call(__rt.member(${obj}, ${q(n.callee.name)}), ${args}, ${obj}, ${L}))`;
        }
        return `__rt.call(${this.expr(n.callee)}, ${args}, null, ${L})`;
      }

      case 'Member':
        return `__rt.member(${this.expr(n.obj)}, ${q(n.name)})`;

      case 'Index':
        return `__rt.index(${this.expr(n.obj)}, ${this.expr(n.index)})`;

      case 'Slice': {
        const L = n.line ?? 0;
        const start = n.start ? this.expr(n.start) : 'null';
        const end = n.end ? this.expr(n.end) : 'null';
        return `__rt.slice(${this.expr(n.obj)}, ${start}, ${end}, ${L})`;
      }
    }
    throw new OslError(`Unknown expression '${n.type}'`, n.line);
  }

  /**
   * f-string 在编译期拆开，不再走运行时的 `evalExpression`。
   * `{{` / `}}` 是字面花括号，规则和解释器一模一样。
   */
  private template(tpl: string): string {
    const parts: string[] = [];
    let lit = '';
    let i = 0;
    while (i < tpl.length) {
      const ch = tpl[i];
      if (ch === '{' && tpl[i + 1] === '{') {
        lit += '{';
        i += 2;
        continue;
      }
      if (ch === '}' && tpl[i + 1] === '}') {
        lit += '}';
        i += 2;
        continue;
      }
      if (ch !== '{') {
        lit += ch;
        i++;
        continue;
      }
      let depth = 0;
      let j = i;
      for (; j < tpl.length; j++) {
        if (tpl[j] === '{') depth++;
        else if (tpl[j] === '}' && --depth === 0) break;
      }
      if (j >= tpl.length) {
        lit += ch;
        i++;
        continue;
      }
      if (lit) {
        parts.push(q(lit));
        lit = '';
      }
      parts.push(`__rt.str(${this.expr(parseExpressionSource(tpl.slice(i + 1, j)))})`);
      i = j + 1;
    }
    if (lit) parts.push(q(lit));
    return parts.length ? `("" + ${parts.join(' + ')})` : '""';
  }
}

/* -------------------------------------------------------------- 杂项 */

function numLit(v: number): string {
  if (Number.isFinite(v)) return String(v);
  return v > 0 ? 'Infinity' : '-Infinity';
}

function basename(p: string): string {
  const i = p.lastIndexOf('/');
  return i < 0 ? p : p.slice(i + 1);
}
