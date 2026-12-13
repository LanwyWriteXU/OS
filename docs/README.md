# Oriel System 文档

两门语言（OSL / OML）与平台的说明，对应 1.1 "Origin"（构建号 23）。
行为以 `src/` 的代码为准，文档只解释为什么这样做。

## 从哪读起

| 你的目的 | 建议顺序 |
| --- | --- |
| 第一次接触 | 仓库 [README](../README.md) → [osl/01-overview.md](osl/01-overview.md) → [oml/01-overview.md](oml/01-overview.md) |
| 改界面 | [oml/02-widgets.md](oml/02-widgets.md) → [oml/03-bindings.md](oml/03-bindings.md) → [oml/04-styling.md](oml/04-styling.md) |
| 写脚本 | [osl/02-syntax.md](osl/02-syntax.md) → [osl/03-functions.md](osl/03-functions.md) → [osl/06-stdlib.md](osl/06-stdlib.md) |
| 改系统源码链路 | [system-source.md](system-source.md) → [distribution.md](distribution.md) |
| 接着写什么 | [plan.md](plan.md) |
| 进语言实现 | [bootstrap.md](bootstrap.md) → [osl/07-ast.md](osl/07-ast.md) |

## OSL — Oriel Software Language

缩进敏感的脚本语言，语法接近 Python，驱动所有交互逻辑。

| 文档 | 内容 |
| --- | --- |
| [osl/01-overview.md](osl/01-overview.md) | 执行模型、值类型、真值规则、相等与转换 |
| [osl/02-syntax.md](osl/02-syntax.md) | 词法、字面量、运算符、控制流 |
| [osl/03-functions.md](osl/03-functions.md) | 函数、闭包、类与继承、作用域规则 |
| [osl/04-errors.md](osl/04-errors.md) | 异常、类型化错误、栈追踪、执行限制 |
| [osl/05-modules.md](osl/05-modules.md) | 多文件：import / from、解析规则、缓存 |
| [osl/06-stdlib.md](osl/06-stdlib.md) | 全局函数与标准库命名空间 |
| [osl/07-ast.md](osl/07-ast.md) | AST 契约：节点字段、行号来源、自举比对约定 |

## OML — Oriel Markup Language

描述界面的 XML 方言，属性值是 OSL 表达式，界面上没有一个硬编码控件。

| 文档 | 内容 |
| --- | --- |
| [oml/01-overview.md](oml/01-overview.md) | 文档模型、挂载与刷新、表达式求值 |
| [oml/02-widgets.md](oml/02-widgets.md) | 全部标签与关键属性 |
| [oml/03-bindings.md](oml/03-bindings.md) | 插值、事件、双向绑定、For、if/visible |
| [oml/04-styling.md](oml/04-styling.md) | 布局属性、class/variant、设计令牌 |
| [oml/05-i18n.md](oml/05-i18n.md) | 多语言机制与新增语言的步骤 |

## 应用

只挑有实现细节可写的两个；其余应用短，直接读 `src/apps/<id>/`。

| 文档 | 内容 |
| --- | --- |
| [apps/ide.md](apps/ide.md) | IDE：布局、快捷键、运行模型与实现 |
| [apps/utilities.md](apps/utilities.md) | Tasks、Clock、Preview、Logs 与系统设置项 |

## 系统源码与分发

系统自己的 OSL/OML、图标、语言包与文档，如何在构建期内联、启动时写进 VFS、
运行时被优先读取，以及升级时如何避免冲掉用户改动。分发文档回答另一半：
新版本怎么到用户手上，什么情况下才值得引入网络。

| 文档 | 内容 |
| --- | --- |
| [system-source.md](system-source.md) | 四段链路、覆盖判定、现状缺陷、目标规则、实施清单与验收 |
| [distribution.md](distribution.md) | bundle 作为发行单元、三条送达通道、网络更新的三道门槛 |

## 自举与编译后端

用 OSL 写一个 OSL 解释器（S0–S5），以及把 AST 编译成 JS 的执行后端（C1–C3）。
两条线正交：自举解决「语言能描述自己」，编译解决「跑得够快」。

| 文档 | 内容 |
| --- | --- |
| [bootstrap.md](bootstrap.md) | 开发链路：基线实测、前置改造、S0–S3 与 C1–C3、验收命令、性能预算、风险 |
| [osl/07-ast.md](osl/07-ast.md) | 自举解析器与编译器共同的输入契约 |

## 其他

- [migration-1.1.md](migration-1.1.md) — 从 1.0 升级到 1.1 的行为变化
- [screenshots/](screenshots/) — 界面截图（默认 `desktop.jpg`）

## 约定

- 指实现位置用符号名（`Kernel.boot()`、`parseOmlCached()`），不写行号。行号随重构漂，符号名可以搜。
- 数字（行数、token、节点、步数）来自仓库实测，复现命令写在对应文档里。
