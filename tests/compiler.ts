/**
 * C1 验收：编译后端和解释器跑同一份代码，输出逐字节一致。
 *
 * 运行：
 *   ./node_modules/.bin/esbuild tests/compiler.ts --bundle --platform=node \
 *     --format=cjs --outfile=.tmp/compiler.cjs
 *   node .tmp/compiler.cjs
 *
 * 三部分：
 *   1. 小程序的 stdout 差分（语言特性逐条覆盖）
 *   2. 真实代码：markdown.osl 在两边跑同一篇文档
 *   3. 全语料只编译不执行，确认没有生成器覆盖不到的节点
 */
import { Interpreter, NativeFunction, NativeObject, OslErrorValue } from '../src/osl/interp';
import { compileFor, installCompiler } from '../src/osl/compiler';
import { tsFrontEnd } from '../src/osl/frontend';
import { parseProgram } from '../src/osl/parser';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

installCompiler();

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) fails++;
  console.log(`${cond ? '✓' : '✗'} ${name}${extra ? '  ' + extra : ''}`);
};

/** 两边共用的内置库：只能纯计算，不能碰桌面。 */
function mk(backend: 'interp' | 'compile', opts: any = {}) {
  const i = new Interpreter({}, { backend, frontEnd: tsFrontEnd, maxSteps: 20_000_000, ...opts });
  const out: string[] = [];
  const put = (...a: any[]) => out.push(a.map((x) => i.toStr(x)).join(' '));
  const def = (name: string, fn: (...a: any[]) => any) => i.define(name, new NativeFunction(name, fn));
  def('print', put);
  def('len', (v: any) => (typeof v === 'string' ? v.length : (v?.length ?? v?.size ?? 0)));
  def('str', (v: any) => i.toStr(v));
  def('int', (v: any) => parseInt(String(v), 10) || 0);
  def('float', (v: any) => parseFloat(String(v)) || 0);
  def('bool', (v: any) => i.truthy(v));
  def('range', (a: any, b?: any) => {
    const s = b === undefined ? 0 : Number(a) || 0;
    const e = b === undefined ? Number(a) || 0 : Number(b) || 0;
    return Array.from({ length: Math.max(0, e - s) }, (_, k) => s + k);
  });
  def('sorted', (v: any) => (Array.isArray(v) ? [...v].sort() : []));
  def('sum', (a: any[]) => (Array.isArray(a) ? a.reduce((x, y) => x + Number(y), 0) : 0));
  def('typeof', (v: any) =>
    v === null || v === undefined ? 'null' : Array.isArray(v) ? 'list' : v instanceof Map ? 'dict' : typeof v,
  );
  i.define('math', new NativeObject('math', {
    min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil,
    abs: Math.abs, round: Math.round, sqrt: Math.sqrt,
  }));
  for (const t of ['Error', 'TypeError', 'ValueError', 'RangeError']) {
    def(t, (m: any = '') => new OslErrorValue(t, String(m)));
  }
  i.loader = (p: string) => {
    const rel = p.replace(/^\//, '');
    for (const cand of [rel, 'src/' + rel]) {
      if (existsSync(cand)) return readFileSync(cand, 'utf8');
    }
    return null;
  };
  return { i, out };
}

/** 两边各跑一遍，比对 stdout 和（若都报错）错误首行。 */
function same(name: string, src: string) {
  const a = mk('interp');
  const b = mk('compile');
  if (b.i.backend !== 'compile') {
    ok(name, false, '编译器没装上');
    return;
  }
  const grab = (side: ReturnType<typeof mk>) => {
    // 相对路径的 import 从测试夹具目录解析
    side.i.modulePath = 'tests/fixtures/main.osl';
    let err = '';
    try {
      side.i.run(src);
    } catch (e: any) {
      err = String(e.message ?? e);
    }
    return { out: side.out.join('\n'), err };
  };
  const ra = grab(a);
  const rb = grab(b);
  const sameOut = ra.out === rb.out;
  const sameErr = ra.err === rb.err;
  const detail = sameOut && sameErr ? '' : `\n    解释器: ${JSON.stringify(ra.out)} ${ra.err}\n    编译后: ${JSON.stringify(rb.out)} ${rb.err}`;
  ok(name, sameOut && sameErr, detail);
}

/* ------------------------------------------------------------ 小程序 */

const CASES: Array<[string, string]> = [
  ['算术与优先级', `print(1 + 2 * 3)
print((1 + 2) * 3)
print(2 ** 10, 7 // 2, 7 % 3, -2 ** 2)
print(1 / 4)
print(1 + True)`],

  ['字符串与 f-string', `let n = 3
print(f"n={n} ok={{brace}}")
print("a" + 1)
print("ab" * 3)
print("Hello".upper(), " x ".strip())
print("a,b,c".split(",").join("-"))`],

  ['列表', `let a = [3, 1, 2]
a.append(5)
a.insert(0, 9)
print(a, len(a))
print(a[0], a[-1], a[1:3])
print(a.pop(), a.shift())
print([1, 2] + [3])
print(sorted([3, 1, 2]), sum([1, 2, 3]))`],

  ['字典', `let d = {"a": 1, "b": 2}
d.c = 3
print(d.a, d["b"], len(d))
for k, v in d:
    print(k, v)
print("a" in d, "z" in d)
print(d.keys())`],

  ['循环与跳转', `let i = 0
let s = 0
while i < 10:
    i += 1
    if i % 2 == 0:
        continue
    if i > 7:
        break
    s += i
print(s)
for x in range(3):
    for y in range(3):
        if y == 1:
            continue
        print(x, y)`],

  ['函数、闭包、默认参数', `fn fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
print(fib(15))

fn greet(name, punct="!"):
    return "hi " + name + punct
print(greet("a"), greet("b", "?"))

fn counter():
    let c = [0]
    return fn():
        c[0] += 1
        return c[0]
let c = counter()
print(c(), c(), c())`],

  ['lambda 与列表方法', `let xs = [1, 2, 3, 4]
print(xs.map(x => x * 2))
print(xs.filter(fn(x):
    return x % 2 == 0
))
print(xs
    .map(x => x + 1))`],

  ['类与继承', `class Base:
    fn init(n):
        self.n = n
    fn label():
        return "base:" + str(self.n)
    fn bump(k=1):
        self.n += k
class Child extends Base:
    fn label():
        return "child:" + str(self.n)
let o = Child(2)
o.bump()
print(o.label(), o.n)
print(typeof(o))`],

  ['异常', `try:
    raise ValueError("bad")
except e:
    print(e.type, e.message)
try:
    throw {"kind": "ctl", "v": 7}
except e:
    print(e.kind, e.v)
fn f():
    try:
        return "in"
    finally:
        print("finally")
print(f())`],

  ['赋值各种目标', `let x = 1
x += 4
print(x)
let d = {"k": 2}
d.k *= 3
print(d.k)
let a = [1, 2]
a[0] += 10
print(a)
class Box:
    fn init():
        self.v = 1
fn box():
    return Box()
let b = box()
b.v += 5
print(b.v)`],

  ['真值与逻辑', `print(0 or 5, 1 and 2, None or "x")
print(not 0, not [1], not "")
print(1 == 1.0, [1, 2] == [1, 2], {"a": 1} == {"a": 1})
print(3 > 2 if 1 else 2, 1 ? "y" : "n")`],

  ['切片与索引', `let s = "abcdef"
print(s[1:3], s[:2], s[2:], s[-2:])
let a = [1, 2, 3, 4, 5]
print(a[1:4], a[:2], a[3:])`],

  ['模块', `import "util.osl" as u
from "util.osl" import twice
print(u.twice(4), twice(5), u.name())`],

  ['未捕获的错误信息', `fn boom(n):
    raise TypeError("nope " + str(n))
boom(1)`],

  ['未定义名字', `print(missing_name)`],

  ['成对遍历', `let pairs = [["a", 1], ["b", 2]]
for k, v in pairs:
    print(k, v)
for k, v in {"x": 1, "y": 2}:
    print(k, v)
for ch in "hey":
    print(ch)`],

  ['try 里跳转', `for i in range(6):
    try:
        if i == 1:
            continue
        if i == 4:
            break
        print("body", i)
    finally:
        print("fin", i)
fn f():
    try:
        return "early"
    finally:
        print("cleanup")
print(f())`],

  ['继承的 init 与遮蔽', `class A:
    fn init(v):
        self.v = v
    fn show():
        return "A" + str(self.v)
class B extends A:
    fn show():
        return "B" + str(self.v)
let x = [A(1), B(2)]
for o in x:
    print(o.show())
print(x[1].v)`],

  ['f-string 嵌套', `let d = {"k": 1}
let n = 2
print(f"{d.k}-{n + 1}-{{lit}}")`],

  ['递归深度', `fn down(n):
    if n <= 0:
        return 0
    return down(n - 1)
print(down(120))`],
];

for (const [name, src] of CASES) same(name, src);

/* ------------------------------------------------------- 步数保护 */

{
  const { i } = mk('compile', { maxSteps: 5000 });
  let msg = '';
  try {
    i.run(`let n = 0
while True:
    n += 1`);
  } catch (e: any) {
    msg = String(e.message);
  }
  ok('编译后端也受 maxSteps 限制', msg.includes('Execution limit'), msg.split('\n')[0]);
}

{
  let ticks = 0;
  const { i } = mk('compile', {
    tickEvery: 1000,
    onTick: () => {
      ticks++;
      if (ticks === 3) i.requestCancel();
    },
  });
  let msg = '';
  try {
    i.run(`let n = 0
while True:
    n += 1`);
  } catch (e: any) {
    msg = String(e.message);
  }
  ok('编译后端响应 requestCancel', msg.includes('执行已取消'), `ticks=${ticks}`);
}

/* ------------------------------------------------------- 真实代码 */

{
  // 一篇文章太短，冷启动会盖过差距；重复到几 KB 再量
  const DOC = `# 标题

正文 **加粗** 和 \`代码\`。

- 一
- 二

\`\`\`js
let a = 1
\`\`\`
`.repeat(40);
  const SRC = 'src/system/markdown.osl';
  const run = (backend: 'interp' | 'compile') => {
    const { i } = mk(backend, { maxSteps: 80_000_000 });
    i.run(readFileSync(SRC, 'utf8'), i.globals, SRC);
    i.steps = 0;
    const t0 = performance.now();
    const blocks = i.callByName('parse', [DOC]);
    const dt = performance.now() - t0;
    return { blocks: JSON.stringify(blocks), steps: i.steps, ms: dt };
  };
  const a = run('interp');
  const b = run('compile');
  ok(
    'markdown.osl 两边结果一致',
    a.blocks === b.blocks,
    `${a.blocks === b.blocks ? '' : `\n    ${a.blocks.slice(0, 200)}\n    ${b.blocks.slice(0, 200)}`}`,
  );
  console.log(
    `    parse ${DOC.length} 字符：解释 ${a.ms.toFixed(0)} ms / 编译 ${b.ms.toFixed(0)} ms → ${(a.ms / b.ms).toFixed(1)}×`,
  );
}

/* --------------------------------------------------------- 全语料 */

{
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.osl')) files.push(p);
    }
  };
  walk('src');

  const i = mk('compile').i;
  const compile = compileFor(i);
  let bad = 0;
  let nodes = 0;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    try {
      const ast = parseProgram(src);
      compile(ast);
      nodes += countNodes(ast);
    } catch (e: any) {
      bad++;
      console.log(`   ${f}: ${String(e.message).split('\n')[0]}`);
    }
  }
  ok('全部 .osl 都能编译', bad === 0, `${files.length} 文件 / ${nodes} 节点`);
}

function countNodes(ast: any): number {
  let n = 0;
  const walk = (v: any) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v.type === 'string') n++;
    for (const k of Object.keys(v)) if (k !== 'type') walk(v[k]);
  };
  walk(ast);
  return n;
}

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`);
process.exitCode = fails ? 1 : 0;
