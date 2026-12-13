# OSL 自举与编译后端 — 开发链路

两条正交的路线，同一份施工图：

- **S 系列（自举）**：用 OSL 写 OSL 的前端与求值器，解决"语言能描述自己"；
- **C 系列（编译后端）**：把 AST 编译成 JS，解决"跑得够快"。

当前进度：S0–S3 已完成（词法器、解析器与宿主逐 token、逐字段、逐键序一致，且已接进
运行时——`sys.setFrontEnd("osl")` 之后所有解释器都换用它），C1 已完成（`sys.setBackend("compile")`
之后新建的解释器改用生成的 JS，自举解析器快 13 倍），下一步是 C2 的三边差分。
所有数字都是在本仓库实测的，复现命令在[§2](#2-基线实测可复现)。
文中的实现位置多是写这段时的行号，重构后会漂；按文件名加相邻的符号名搜更快。

配套文档：[AST 契约](osl/07-ast.md)（编译器与自举解析器共同的输入契约）。

---

## 1. 先定义清楚「自举」

同一个词在这里有四种含义，成本差一个数量级。链路按 L0 → L3 递进，每一级都能独立交付。

| 级别 | 含义 | 宿主还需要负责 | 现状 |
| --- | --- | --- | --- |
| **L0 半自举** | OSL 负责**解析**，TS 仍负责执行 | 词法、语法错误的报错；执行全速 | ✅ 已完成 |
| **L1 解释器** | OSL 自己解析 + 自己求值，宿主只提供原语 | VFS、DOM、定时器、渲染 | 未开始 |
| **L2 两级自举** | 用 L1 解释器跑 L1 自己的源码 | 同上 | 未开始 |
| **L3 系统自举** | 窗口管理器、OML 渲染器也搬进 OSL | 只剩 DOM / VFS / 定时器原语 | 未开始 |

**判断**：L0 有实用价值（解析器可替换、可热更新、错误提示可做得更细），L1/L2 是
"能跑通"的技术演示，L3 才是 README 里那句"TS 只负责解释、渲染和系统调用"的完全体，
但代价是桌面明显变卡。

**2026-12 调整**：另开一条**编译后端**路线（把 OSL 编译成 JS，见
[§4 的 C 系列](#编译后端-c-系列)），优先级高于 L1/L2。原因是性能：L1 求值器跑在
慢 20 倍的宿主上只能当演示，跑在编译后端上才有实用价值。两条线正交——
自举解决"语言能描述自己"，编译解决"跑得够快"，互不替代。

---

## 2. 基线（实测，可复现）

```bash
pnpm bench                 # = esbuild 打包 devkit + 跑 bench
pnpm devkit tokens         # S1 验收：逐 token 比对
pnpm devkit ast            # S2 验收：逐字段比对
```

一次典型输出（Node 22 / 桌面浏览器量级相当，波动 ±10%）：

```
吞吐   fib(22) 1244 ms / 515,815 步 → 414,577 步/秒
嵌套   21,000 个 AST 节点 544 ms / 414,014 步 → 20 步/节点，38,625 节点/秒
       折算：自举解释器里每解释一个 AST 节点，要多花 20 个外层步
深度   OSL 调用栈实测上限 ≈ 1797（再深宿主抛 RangeError，不是干净报错）
语料   22 个文件 / 5364 行 / 145,629 字符 / 37,108 token / 19,584 AST 节点
预算   前端（全语料）≈ 25.8M 步 ≈ 57.3 s（按 450k 步/秒）
负载   markdown.parse(12516 字符) 156 ms / 179,911 步 → 自举后约 8.0 s（×20）
```

前端拆开看（`pnpm frontend`，随 S1/S2 落地换成了实测值）：

```
词法   22 文件 / 145,629 字符 → 37,108 token，7045 ms / 9.77M 步 → 67 步/字符，20,672 字符/秒
解析   shell.osl 39,897 字符 → 3938 ms / 4.29M 步 → 109 步/字符
合计   词法 9.8M + 解析 15.7M = 25.4M 步 ≈ 56.5 s
```

四条结论：

1. **宿主吞吐约 39 万步/秒**。`Interpreter.steps` 是唯一的通用计量单位。
2. **每解释一个 AST 节点，要多花约 20 个外层步**（最小求值器，含一层作用域链；
   完整求值器带 `call`/`if`/`ret` 分发时约 31 步）。这就是自举的税率。
3. **递归深度上限约 1800 层**，超过是宿主 JS 栈的 `RangeError`，不是干净报错。
   `interp.ts:169` 的 `maxDepth = 180` 是保守护栏，不是物理极限。
4. **全语料前端约 57 秒**（词法 + 解析，全是实测）。换成"每个文件"更有意义：
   177 步/字符 → `shell.osl`（4 万字符）约 6 秒，普通应用（0.8–1 万字符）1–3 秒。
   所以 L0 半自举能跑，但**必须配 AST 缓存**，否则每开一个窗口都要等几秒。

### 语料规模

!!! warning "数字会变"

    下表是 **S2 验收时**的快照。系统源码还在长，当前值是 6366 行 / 177,372 字符 /
    43,072 token / 22,680 节点（23 个文件），实时数字以 `pnpm check` 的输出为准。

| 文件 | 行 | 字符 | token | AST 节点 |
| --- | --- | --- | --- | --- |
| `system/shell.osl` | 1407 | 39,897 | 9,972 | 5,196 |
| `system/markdown.osl` | 301 | 8,583 | 2,100 | 1,143 |
| `apps/ide/ide.osl` | 418 | 10,377 | 2,792 | 1,480 |
| `apps/files/files.osl` | 329 | 8,097 | 2,391 | 1,252 |
| `osl/self/lexer.osl` + `parser.osl` | 808 | 22,203 | 5,939 | 3,130 |
| 其余 16 个应用 | 1911 | 45,178 | 12,054 | 6,290 |
| **合计** | **5364** | **145,629** | **37,108** | **19,584** |

自举源码本身也在这份语料里——每次 `pnpm devkit ast` 都在验证"OSL 解析器能解析
自己的源码，且产出与宿主逐字段一致"。

`nodes / token ≈ 0.52`，`chars / token ≈ 3.83` — 估算前端成本时用这两个比值。

### 预算换算

| 场景 | 原生 | 自举后（×20） | 是否可用 |
| --- | --- | --- | --- |
| 解析单个应用的 `.osl`（≈220 行） | ≈0.5 s | ≈1 s | 可用 |
| 解析全部系统源码（4.4k 行） | ≈1.2 s | ≈30 s | 一次性，需缓存 |
| `markdown.parse` 一篇 12 KB 文档 | 0.16 s | 8.0 s | 勉强，需要进度反馈 |
| 启动 shell（解析 + 顶层执行） | ≈1.3 s | ≈30 s（估算） | 只能当演示 |

估算口径：词法 40 步/字符、解析 200 步/token、求值 ×20。最后一行没有直接测到——
桩宿主会在 `shell.osl:109` 那类 `sys.info()` 调用上炸掉，所以按 `≈400 步/行` 的密度外推。

**这不是"能不能"的问题，是"要不要在每个窗口都付一次"的问题。** 所以 L1 的产品形态应该是
一个独立的 "Interpreter" 应用，而不是替换 `Kernel.open()` 里的解释器。

---

## 3. 前置改造

按阻塞关系排序。P0 不做，后面全是空转。

### P0 — 阻塞项（已完成）

**P0-1 `raise` 带不了值** ✅

- 原位置：`interp.ts` 的 `Raise` 分支——非 `OslErrorValue` 的值会被 `toStr()` 成 message。
- 已做：新增 `throw v` 语句，走 `ThrownSignal` 原样传递，`except e` 绑定 `v` 本身；
  `raise` 行为完全不变（向后兼容）。`throw` 仍会执行 `finally`、仍穿透函数调用；
  逃到最外层时变成 `未捕获的 throw: …` 错误，不会把裸值丢给宿主。
- 语义文档：[osl/04-errors.md](osl/04-errors.md#throw携带任意值)。

**P0-2 上限写死、无法中断** ✅

- 原位置：`Interpreter.maxSteps = 4_000_000` / `maxDepth = 180` 是裸字段，
  `kernel.ts`、`overlay.ts` 六处 `new Interpreter()` 都用默认值。
- 已做：`InterpreterOptions`（`maxSteps` / `maxDepth` / `onTick` / `tickEvery`）作为
  构造函数第二个参数；`eval` 里每 `tickEvery` 步（默认 5 万，约 0.1 s）回调一次，
  回调抛异常即中断；另有 `requestCancel()` 供外部取消，`run()` 开始时自动清除。
- 用法见 [osl/04-errors.md](osl/04-errors.md#执行限制)。

**P0-3 只有行号没有列号** ✅

- 原位置：`Token` 只有 `line`，`OslSyntaxError` 也只有 `line`。
- 已做：`Token.col`（1 基、按字符计）、`OslSyntaxError.col`，词法器与解析器的报错
  全部带上列号：`Unexpected token '}' (line 64, col 12)`。

三项都由 `tests/p0-lang.ts` 覆盖，`pnpm check` 一条命令跑完（含 23 个 `.osl` 的
全语料解析回归，规模必须仍是 6366 行 / 43,072 token / 22,680 节点）。

### P1 — 强烈建议

| 编号 | 问题 | 位置 | 改法 | 收益 |
| --- | --- | --- | --- | --- |
| P1-1 | 没有 `match` | `src/osl/parser.ts:99` | `match x:` + `case "num":`，宿主编译成跳转表 | 求值器主循环省 30%+ 步数 |
| P1-2 | 未知成员静默返回 `None` | `interp.ts:881` | `strict` 开关：未知属性抛错 | 拼错 `node.op` 不再无声失败 |
| P1-3 | `import` 是快照 | `interp.ts:395` | 改成包 Env 的 live proxy，或做循环检测 | 多文件解释器必需 |
| P1-4 | 逐字符 `s[i]` + `ord()` | `builtins.ts:720` | 加 `s.codeAt(i)` 或 `str.codes()` | 词法器省 2–3 倍时间 |

P1-3 细节：`import` 走 `Object.fromEntries(modEnv.vars)`，导入瞬间复制。A↔B 循环依赖时
B 永远看不到 A 在 import 之后定义的函数，而且**不报错**。3000 行的解释器拆成三四个
文件时几乎必然踩到。

### P2 — 顺手

| 编号 | 内容 | 说明 |
| --- | --- | --- |
| P2-1 | `assert cond, msg` | conformance 套件必需；当前用 `if not x: throw …` + 测试侧捕获凑合 |
| P2-2 | 参数个数校验（strict） | 现在多传丢弃、少传 `null`（`interp.ts:986`），拼错变量名能静默跑完 |
| P2-3 | 列表推导 | 能把 lexer/parser 代码压掉约 15%，宿主实现成本很低 |
| P2-4 | 修块体 lambda 的位置限制 | 见 [07-ast.md](osl/07-ast.md#已知缺陷)，自举前必须钉住行为 |

### 明确不做

- **正则**。自举时你还得实现 JS 的 `RegExp` 语义，坑放大十倍。手写扫描器才是对的。
- **标准库扩张**（网络、DOM 之类）。凡宿主原生实现的，自举层要么再实现一遍，要么缺席。
- **类/继承继续膨胀**。解释器用不到继承，`class` 只允许方法已经够。

一句话原则：**自举的可行度反比于语言里"依赖宿主的特性"数量**，所以改进应该往
性能、诊断、工具链走，而不是加语法糖。

---

## 4. 阶段路线

两条线，每个阶段都有独立验收，做完就能停。

- **S 系列（自举）**：S0 地基 → S1 词法 → S2 语法 → S3 接线 → S4 求值器 → S5 两级。
  解决"语言能描述自己"。
- **C 系列（编译后端）**：C1 代码生成 → C2 差分 + 插桩 → C3 静态提升。
  解决"跑得够快"。

**执行顺序：S3 → C1 → C2 → S4 → C3 → S5。** S3 很便宜，且是 C1 的前置（编译器消费
的就是 `frontEnd` 产出的 AST）；C1/C2 让 S4 有可接受的运行速度；C3 与 S5 均可选。

### S0 — 地基 ✅

产出：

- P0-1 / P0-2 / P0-3 落地（见 §3）；
- `docs/osl/07-ast.md`：AST 与 token 契约；
- `tools/osl-devkit.ts`：`bench` / `tokens` / `ast` 三个子命令；
- `tests/p0-lang.ts`：12 项语言验收 + 全语料解析回归；
- `.github/workflows/check.yml`：PR / push 跑 `pnpm check`。

验收：

```bash
pnpm check     # tsc --noEmit + tests/p0-lang.ts（12 项全过）
pnpm bench     # 基线数字可复现
```

退出条件：既有 17 个应用在 P0 改动后行为不变（打开、点击、保存都正常）。

### S1 — 词法器 ✅

- 产出：`src/osl/self/lexer.osl`（约 330 行）导出 `lex(src) -> [{ t, v, line, col }]`
- 验收：`pnpm devkit tokens` —— **72 项全过**：20 个 `.osl` × 原样/LF 两种换行，
  加 26 个极端用例（续行、三引号、转义、`**=`、`;`、纯注释、CRLF 空行…）
- 实测：**20,860 字符/秒，约 67 步/字符**（shell.osl + markdown.osl + ide.osl 共 5.9 万字符 / 2.8 s）

必须复刻的边角（按踩坑概率排序）：

1. `\t` 记 4 列；空行与纯注释行**不产生** `INDENT`/`DEDENT`；
2. 括号内抑制 `NEWLINE`（`depth` 计数器），`;` 等价 `NEWLINE`，`\` 续行；
3. f-string 前缀 `f"` / `f'` / 三引号，`value` 保留**原始模板**，不在词法阶段展开；
4. 字符串转义 `\n \t \r \0 \\ \" \' \` \xNN \u{...}`；
5. 数字允许 `_` 分隔、前导 `.5`、指数 `1e9`；
6. 三字符运算符 `**=` 必须在两字符之前匹配（`OPS3` / `OPS2` 顺序敏感）。

顺带修掉一个宿主缺陷：**CRLF 文件的空行被记成两行**，之后每个空行都让行号 +1，
Windows 检出下的报错行号整体偏移。`src/osl/lexer.ts` 与 `self/lexer.osl` 同步修正，
现在 LF / CRLF 报出的行号一致——词法比对的 72 项里专门留了两条 CRLF 用例锁住它。

### S2 — 解析器 ✅

- 产出：`src/osl/self/parser.osl`（634 行）导出 `parse(src) -> Program`
- 用**优先级爬升**而不是十层函数下降：绑定力 `or 1 · and 2 · 比较 3 · +- 4 · */% 5 · ** 6`，
  前缀 `-` 取右操作数 6（于是 `-a ** 2` = `-(a**2)`）、`not` 取 3（于是 `not a == b` = `not (a==b)`）
- 验收：`pnpm devkit ast` —— **72 项全过**，字段、值、**键顺序**三者全一致；
  语料里包含 `lexer.osl` 与 `parser.osl` 自己
- 实测：**109 步/字符**（`shell.osl` 4 万字符 / 3.9 s）
- 与宿主的唯一差异：宿主的括号 lambda 用 try/rollback 试解析（`parser.ts:567`），
  这里换成确定性 lookahead，接受的语言完全相同，但不再有异常开销

六个已知的坑（全部已覆盖，实现时没有一个需要特殊处理）：

1. 三元两种写法归一成 `Ternary`，`line` 取左侧表达式；
2. `not in` / `is not` 是双 token 组合，`in` / `is` 是 `NAME` 不是 `OP`；
3. 切片 `[a:b]` 两端都可省，缺省是 `null` 而不是 `None` 节点；
4. `fn(x):` 块体 lambda 与 `fn(x) => …` 产出不同节点（`LambdaBlock` vs `Lambda`），
   且 `defaults` 键只在 `fn(…)` 形式里出现；
5. `export` 是空操作，直接解析后面的语句（`parser.ts:145`）；
6. 块体 lambda 只能出现在块的最后一条语句（[07-ast.md](osl/07-ast.md#已知缺陷)，
   自举侧照抄现状，等 P2-4 一起修）。

### S3 — L0 半自举接线 ✅

- 把 `Interpreter` 里的 `parseProgram` 抽成可注入的 `frontEnd`；
- 加开关 `osl.frontEnd = 'ts' | 'osl'`，默认 `ts`；
- **补 `run()` 的 AST 缓存**：按源码哈希做 LRU。AST 在执行期不被修改，缓存是安全的
  （`execBlock` 只读节点）；
- IDE 增加"用 OSL 解析"选项，把解析耗时打到输出面板。

实际落地时，原计划有两处不够，改成了现在的形状：

| 原计划 | 实际 | 为什么 |
| --- | --- | --- |
| 缓存挂在 `Interpreter` 上 | 挂在 `frontEnd` 上，`WeakMap` 分桶 | 每个窗口都 `new Interpreter()`，实例级缓存等于没有 |
| `osl.frontEnd` 一个全局变量 | 会话级状态 + 每实例快照 | 窗口、对话框、终端、脚本解释器必须一致，否则一半一半 |
| 没提返回值要降级 | `plainValue()` 递归把 `Map` 转普通对象 | **不加这步整个方案不可用**：OSL 的 dict 是 `Map`，宿主 `execBlock` 用 `node.type` 取属性会全是 `undefined` |

另外抽出 `self-runtime.ts`：跑自举源码的最小内置库，`devkit` 与内核共用一份。
一开始在 boot 侧另写了一套，`str()` 用了 `String(v)` 而不是 `toStr`，浮点格式化
不一致，AST 比对全红——这种"看起来一样的内置库"分两份就一定会漂。

实测（Node 22，`µs/字符` 越低越好）：

```
boot            62 ms                      # 启动自举解析器（一次性）
about.osl      504 ms  195.3 µs/字符   2,582 字符
calculator.osl 1015 ms 138.5 µs/字符   7,326 字符
files.osl      1775 ms 181.0 µs/字符   9,806 字符
lexer.osl      1299 ms 115.0 µs/字符  11,294 字符
markdown.osl   1010 ms 117.7 µs/字符   8,583 字符
shell.osl      6185 ms 111.7 µs/字符  55,355 字符
```

比 S2 记录的 109 步/字符慢约 15%，差额就是 `plainValue` 的降级开销。全语料
17.6 万字符折算约 20 秒——比 §2 预算的 57 秒快，因为内置库只有纯计算那一小份。

验收：

- ✅ AST 与宿主逐字节一致：`calculator` / `clock` / `tasks` / `calendar` / `markdown` /
  `lexer.osl` 六个文件全一致；
- ✅ 按真实 VFS 路径（`/usr/share/os/lib/self/parser.osl`）验证：loader 只认绝对路径时，
  `import "lexer.osl"` 的相对解析正确——这条最接近内核实际调用的形态；
- ⬜ 浏览器内 17 个应用在 `'osl'` 下启动：**未跑**。当前环境不允许起 dev server，
  需要手动打开系统、勾上 IDE 的"OSL 解析器"逐一点一遍；
- ✅ `frontEnd` 返回普通 AST，不依赖 `Interpreter` 实例，C1 可直接消费。

**这一步就是 L0 的完整交付**。它的意义不只是演示：C1 消费的就是这个 AST，
S1/S2 从此进入真实管线，而不是解析完就丢掉。

### 编译后端 — C 系列

目标：`compile(ast) -> JS 源码字符串`，`new Function` 执行。**不是替换解释器，而是并存**：
`interp.ts` 留作参考实现和差分 oracle。

#### 为什么不是"闭包编译"

原 S6 设想的"AST → 嵌套 `fn(env)` 闭包树"本质上是把 switch 分派提前到编译期，
每节点仍是一次函数调用，收益 3–5 倍；生成 JS 源码能拿到 V8 的内联与逃逸分析，
收益 8–15 倍，工程量和闭包方案差不多。闭包方案只在"不能 eval"的环境里才有优势
（比如以后加了 CSP），届时作为降级路径。

#### C1 — 代码生成器 ✅

保守路线：**变量全部走 env 对象，不做静态提升**。语义 100% 一致，差分测试容易过。

- `src/osl/compiler.ts`：全部节点 → JS 源码，约 600 行；
- 运行时库直接复用 `Interpreter` 的方法：`getMember` / `binop` / `toStr` / `call`
  绑到生成代码上，不重写；
- f-string 在**编译期**解析子表达式（原来走运行时 `evalExpression` + `exprCache`），
  这是净收益；
- 模块系统保留 loader，`import` 仍在运行时加载。

落地时和计划的差别有三处：

| 计划 | 实际 | 为什么 |
| --- | --- | --- |
| 每个 `.osl` 一条 `new Function` | 一个程序一条，函数是它内部的 JS 闭包 | 每次求值都建函数就没有收益了；闭包还能让 `__env` 少传一层 |
| `if (--__steps < 0)` 内联到循环回边 | 每条语句开头调 `__rt.step(line)` | 语句比节点少，够拦死循环；计步、`onTick`、`cancel` 与解释器共用 `Interpreter.access()` |
| 靠 import 副作用注册编译器 | 显式 `installCompiler()` | 打包器会把没人引用的模块整段摇掉，副作用版在差分测试里直接失效 |

函数对象还是 `OslFunction`，只是多一个 `code` 字段：参数绑定、默认值、`self`、
栈帧仍由 `Interpreter.call()` 负责——所以编译后的函数和解释的函数可以互相调用。

实测（Node 22，`pnpm compile`）：

```
生成   23 文件 / 22,680 节点 → 234 ms（10 ms/文件）
interp  fib(22) 1436 ms / 515,815 步
compile fib(22)   33 ms / 114,628 步
算术    编译是解释的 43.7×
interp  自举解析器 启动 8 ms / 解析 shell.osl 55k 字符 5992 ms
compile 自举解析器 启动 7 ms / 解析 shell.osl 55k 字符  411 ms
前端    编译是解释的 14.6×
✓ 编译后的 AST 与宿主逐字段一致
```

比[§7](#7-性能路线)预估的 8–15 倍还好：解释器每个节点都要过 `switch`、`Map` 查找和
计步，这部分开销编译后直接消失，所以纯算术拿到 40 倍以上；"字符串 + 字典"为主的前端
负载是 13–15 倍，正好是可用的量级——全语料前端从 20 s 掉到 1.4 s。

代价：编译后的 `while True` 是真死循环，`maxSteps` 只剩语句级的拦截，粒度比解释器粗。

#### C2 — 差分测试 + tick 插桩（1 天）

已经落地一半：`tests/compiler.ts` 覆盖 15 组小程序 + `markdown.osl` 真实负载，
两边 stdout 逐字节比对，已接进 `pnpm check`；tick 插桩在 C1 里就用
`Interpreter.access()` 做完了。

剩下的是**第三边**：让 OSL 前端（`self/parser.osl`）也跑在编译后端上，三边一起比。
`pnpm compile` 已经验证过这条路线（编译后的解析器产出与宿主逐字段一致），还缺
`tests/diff/` 目录和 CI 门禁。

#### C3 — 静态变量提升（1–2 天，可选，S4 之后做）

只对"函数内 `let` 声明、且未被 `set` 污染"的变量提升成 JS 局部变量，再拿 2–3 倍。
需要污染分析：`set(name, …)` 按字符串写变量，一旦出现，整个函数回退到 env 对象。
语义风险上一个台阶，**必须 C2 的差分测试先稳**。

#### 明确不做

- 类型推断（OSL 是动态的，收益不抵风险）；
- source map（`__line` 变量够用，报错位置已经够准）；
- AOT 落盘（浏览器里没意义，AST 缓存已经解决重复解析）。

### S4 — 求值器（3–5 天）

- 产出：`src/osl/self/interp.osl`（约 1300 行）+ `src/osl/self/stdlib.osl`（约 400 行）
- 结构建议：`Env` / 值类型判定 / `binop` / `call` / `exec` / `eval` 六个部分，
  控制流用 P0-1 的 `throw` 或 ctl 协议，不要用 `raise` + `json.parse`
- 标准库分工：纯计算（`len/str/int/range/sorted/typeof`）用 OSL 写；
  `fs / sys / ui / win` 直接把宿主的 `NativeObject` 透传（现在这条链路是通的）

验收（三层）：

1. **conformance 套件**：`tests/conformance/*.osl` + `.out`，30–50 个小程序覆盖
   作用域、闭包、类、异常、切片、f-string、数字格式化，stdout 逐字节比对；
2. **语料回归**：20 个 `.osl` 在两层解释器下跑出相同结果（无副作用的纯函数部分）；
3. **性能门限**：`bench` 的"步/节点"不超过 35，全语料前端不超过 30 s。

语义细节清单（这些地方不照抄就会"能跑但结果不同"）：

- `if` / `for` / `while` **不开新作用域**，`execBlock` 复用同一个 `Env`；
- `assign` 只改已存在绑定，`set` 才会新建（`interp.ts:71` vs `:81`）；
- 参数默认值在**被调用方**环境求值（`interp.ts:986`）；
- 每次调用都定义 `self`，普通函数里它是 `null`；
- 方法通过 `native(name, (...args) => call(method, args, obj))` 绑定，取一次方法就固定了 `self`；
- `toStr` 对浮点走 `toFixed(10)` 再去尾（`interp.ts:797`），不平移就会在字符串对比里全红；
- `Map` 的键优先于方法名（`interp.ts:881`）。

### S5 — L2 两级自举（1 天）

- 终端加 `osl self`：用 L1 解释器执行 `src/osl/self/interp.osl` 自身，跑 `hello.osl`；
- 输出进度（解析 X%、执行 Y 步），可 Ctrl+C 中断（依赖 P0-2）。

验收：两层嵌套下 `hello.osl` 输出与原生一致；耗时记录在本文档 §2 下方。

这一阶段的产出主要是**证据**，不是工具。截图 + 实测数字进 README。

!!! note "原 S6「闭包编译」已并入 C 系列"

    见上节。闭包方案不再单独立项，只在"不能 eval 的环境"（例如以后加 CSP）
    作为降级路径保留。

---

## 5. 目录规划

```
src/osl/
  lexer.ts parser.ts interp.ts builtins.ts    宿主实现（保持现状，做基准与差分 oracle）
  frontend.ts      FrontEnd 契约 + AST 缓存（按前端分桶的 LRU）
  boot-frontend.ts 用宿主解析器启动 self/parser.osl，产出可调用的前端
  self-runtime.ts  跑自举源码的最小内置库 + plainValue（devkit 与内核共用）
  compiler.ts       C1 ✅ 代码生成器（AST → JS 源码）+ 生成代码用的运行时
  self/
    lexer.osl        S1 ✅ 362 行
    parser.osl       S2 ✅ 634 行
    interp.osl       S4
    stdlib.osl       S4
    runtime.osl      值类型、fmt、错误对象等公共部分
tools/
  osl-devkit.ts      bench / frontend / tokens / ast / compile
tests/
  p0-lang.ts         S0 语言验收（throw / 中断 / 列号 / 语料回归）
  compiler.ts        C1 差分：解释器 vs 编译后端，stdout 逐字节一致
  diff/              三边差分：解释器 / 编译器 / OSL 前端+编译器（C2）
  conformance/       *.osl + *.out（S4）
docs/
  bootstrap.md       本文
  osl/07-ast.md      AST 契约
```

`self/*.osl` **同时**装进 VFS 的 `/usr/share/os/lib/self/`（可执行，改了就生效）
与 `/usr/src/osl/self/`（仓库镜像，只读）。两者内容同源——都由构建期的
`import.meta.glob` 收上来，只有一份清单。具体接入方式见
[system-source.md](system-source.md)。

---

## 6. 测试策略

| 层 | 手段 | 命令 | 门限 |
| --- | --- | --- | --- |
| 语言 | `tests/p0-lang.ts`：throw / 中断 / 列号 + 全语料解析回归 | `pnpm check` | 12 项全过 |
| 词法 | `devkit tokens`：语料 × 两种换行 + 26 个极端用例 | `pnpm devkit tokens` | 72 项全过 |
| 语法 | `devkit ast` 逐字段 + 键顺序比对 | `pnpm devkit ast` | 72 项全过 |
| 编译 | `tests/compiler.ts`：15 组小程序 + 真实负载，解释器 vs 编译 stdout 逐字节比对 | `pnpm check` | 100% 一致 |
| 三边 | `tests/diff/` 加进 OSL 前端，三边 stdout 比对 | 待建（C2） | 100% 一致 |
| 语义 | conformance 套件的 stdout 逐字节比对 | 待建 | 100% 通过 |
| 性能 | `devkit bench` 步/节点；`devkit frontend` 步/字符；`devkit compile` 倍数 | `pnpm bench` / `frontend` / `compile` | ≤35 步/节点、≤200 步/字符 |

`devkit` 的两个比对子命令在自举源码不存在时只打印提示并正常退出，所以 harness
先于实现落地——S0 已经把它接进 CI（`check.yml`），S1 一提交就开始有真实信号。

---

## 7. 性能路线

| 阶段 | 每节点成本 | 关键手段 |
| --- | --- | --- |
| 当前基线 | 20 步（最小求值器） | — |
| S4 完成 | 25–31 步 | 直白实现，先对后快 |
| + P1-1 `match` | ≈20 步 | 分派从 if 链变跳转表 |
| + AST 快照缓存 | 前端归零 | 按源码哈希缓存序列化后的 AST |
| **+ C1 编译后端** | **实测 4.5 步（折算）** | **外层从解释执行变 JIT** |
| + C3 静态提升 | 1.5–2.5 步 | 局部变量不进 env |

编译后自举的成本换算：20 步/节点 → 4.5 步（fib 的 515,815 步除以 114,628 步），
全语料前端实测从 20 s 降到 1.4 s。
**这才是 L2/L3 可行的前提**；不做编译，L3 的 20 倍税率会直接把交互拖垮。

注意"每节点成本"在编译后是折算值：不再有外层步的概念，用同一程序在解释器里的
步数除以编译后的实测耗时得到，仅用于横向对比。

---

## 8. 风险登记

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 宿主 JS 栈 ~1800 层 | 深层嵌套直接 `RangeError`，且丢栈帧 | 自举 `maxDepth = 800`；解析器用优先级爬升压帧数；在 `onTick` 里主动探测深度 |
| 长任务冻 UI | 30 秒白屏 | P0-2 的 `onTick` + 分片执行；必要时上 Worker |
| 语义漂移 | 两层结果不同，且难定位 | AST 契约 + conformance 套件 + 20 文件回归，三闸齐下 |
| 步数上限 | 4M 默认值在自举下几秒就爆 | 自举实例 `2e8`，同时用 wall clock 看门狗 |
| 模块快照 | 拆文件后函数莫名 undefined | P1-3，或严格禁止循环依赖并在加载器里检测 |
| 编译后失去步数保护 | 死循环直接锁死主线程，比"报错"严重得多 | 已做：每条语句开头 `__rt.step()`，与解释器共用 `maxSteps` / `onTick`；粒度是语句不是节点 |
| 编译语义漂移 | 同一程序两后端结果不同，且难定位 | 三边差分测试（解释器 / 编译器 / OSL 前端+编译器）作为合并门禁 |
| `new Function` 被 CSP 拦截 | 部署环境加 CSP 后编译后端整体失效 | 保留解释器作为默认后端；闭包编译作为降级路径 |

---

## 9. 进度

整体排期（含非语言的部分）在 [plan.md](plan.md)，这一节只跟语言链路。

### 已完成

- [x] S0 地基：P0-1 `throw` / P0-2 构造参数与 `onTick` / P0-3 列号
- [x] S0 工具：`devkit` + `tests/p0-lang.ts` 接进 CI（`check.yml`）
- [x] S1 词法器：`src/osl/self/lexer.osl` 通过 `tokens` 比对（72 项）
- [x] S2 解析器：`src/osl/self/parser.osl` 通过 `ast` 比对（72 项，含键顺序）
- [x] S3 L0 接线：`frontEnd` 注入 + 跨实例 AST 缓存 + `sys.setFrontEnd()` + IDE 开关
- [x] C1 代码生成器：`src/osl/compiler.ts`，全部节点 → JS 源码；差分测试接进 `pnpm check`
- [x] C1 接线：`sys.setBackend("compile")`，`OslFunction.code` 让两种函数互相调用

### 下一步（按此顺序）

- [ ] **C2** 三边差分：`tests/diff/`，把 OSL 前端也放到编译后端上一起比（1 天）
- [ ] **C3** 静态变量提升：污染分析 + 局部变量进 JS（1–2 天，可选）

### 之后

- [ ] S4 求值器 + conformance 套件（C1/C2 之后再做，直接跑在编译后端上）
- [ ] S5 L2 两级自举跑通 `hello.osl`
- [ ] L3 系统自举（单独立项，前置是 C3）

!!! note "排期"

    原 S6「闭包编译」已并入 C 系列，不再单独排期。
