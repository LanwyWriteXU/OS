---
title: 引入
hide:
  - navigation
  - toc
  - footer
---

# Oriel System 文档

一个跑在浏览器里的玩具桌面系统。所有界面由 **OML** 描述，所有逻辑由 **OSL** 编写，
宿主只负责解释、渲染、存文件和管窗口。

当前版本 1.1「Origin」，构建号 23。行为以 `src/` 的代码为准，文档只解释为什么这样做。

![桌面](assets/screenshots/desktop.jpg)

[从 OSL 读起](osl/01-overview.md){ .md-button .md-button--primary }
[看界面截图](gallery.md){ .md-button }

## 两门语言

<div class="grid cards" markdown>

-   :material-script-text-outline:{ .lg .middle } **OSL — Oriel Software Language**

    ---

    缩进敏感的脚本语言，语法接近 Python，驱动所有交互逻辑。同步执行，没有
    Promise；写错就报错，不做隐式兜底。

    [:material-arrow-right: 语言概览](osl/01-overview.md)

-   :material-layers-outline:{ .lg .middle } **OML — Oriel Markup Language**

    ---

    描述界面的 XML 方言。标签是组件，属性是参数，`{...}` 里是 OSL 表达式。
    界面上没有一个硬编码控件。

    [:material-arrow-right: 界面概览](oml/01-overview.md)

-   :material-cog-outline:{ .lg .middle } **系统源码可见**

    ---

    外壳和每个应用都以源码形式住在 `/usr/share/`，文件管理器里能打开、能改，
    刷新一下就生效。改坏了自动回退出厂版。

    [:material-arrow-right: 源码链路](system-source.md)

-   :material-rocket-launch-outline:{ .lg .middle } **语言能描述自己**

    ---

    用 OSL 写 OSL 的词法器与解析器，再把 AST 编译成 JS。自举解决"能描述自己"，
    编译解决"跑得够快"。

    [:material-arrow-right: 自举与编译](bootstrap.md)

</div>

## 从哪读起

| 你的目的 | 建议顺序 |
| --- | --- |
| 第一次接触 | [语言概览](osl/01-overview.md) → [界面概览](oml/01-overview.md) |
| 改界面 | [组件参考](oml/02-widgets.md) → [绑定与事件](oml/03-bindings.md) → [布局与样式](oml/04-styling.md) |
| 写脚本 | [语法](osl/02-syntax.md) → [函数与类](osl/03-functions.md) → [标准库](osl/06-stdlib.md) |
| 改系统源码链路 | [源码链路](system-source.md) → [分发与更新](distribution.md) |
| 接着写什么 | [编码计划](plan.md) |
| 进语言实现 | [自举与编译后端](bootstrap.md) → [AST 契约](osl/07-ast.md) |

## OSL

| 文档 | 内容 |
| --- | --- |
| [概览](osl/01-overview.md) | 执行模型、值类型、真值规则、相等与转换 |
| [语法](osl/02-syntax.md) | 词法、字面量、运算符、控制流 |
| [函数与类](osl/03-functions.md) | 函数、闭包、类与继承、作用域规则 |
| [异常与诊断](osl/04-errors.md) | 异常、类型化错误、栈追踪、执行限制 |
| [多文件模块](osl/05-modules.md) | import / from、路径解析、缓存 |
| [标准库](osl/06-stdlib.md) | 全局函数与各命名空间 |
| [AST 契约](osl/07-ast.md) | 节点字段、行号来源、自举比对约定 |

## OML

| 文档 | 内容 |
| --- | --- |
| [概览](oml/01-overview.md) | 文档模型、挂载与刷新、表达式求值 |
| [组件参考](oml/02-widgets.md) | 全部标签与关键属性 |
| [绑定与事件](oml/03-bindings.md) | 插值、事件、双向绑定、For、if / visible |
| [布局与样式](oml/04-styling.md) | 布局属性、class / variant、设计令牌 |
| [多语言](oml/05-i18n.md) | 词条机制与新增语言的步骤 |

## 应用与系统

只挑有实现细节可写的两个应用；其余应用短，直接读 `src/apps/<id>/`。

| 文档 | 内容 |
| --- | --- |
| [IDE](apps/ide.md) | 布局、快捷键、运行模型与实现 |
| [小应用与设置项](apps/utilities.md) | Tasks、Clock、Preview、Logs 与系统设置 |
| [源码链路](system-source.md) | 四段链路、覆盖判定、目标规则、实施清单 |
| [分发与更新](distribution.md) | bundle 作为发行单元、三条送达通道、更新的三道门槛 |

## 约定

- 指实现位置用符号名（`Kernel.boot()`、`parseOmlCached()`），不写行号。行号随重构漂，
  符号名可以搜。
- 数字（行数、token、节点、步数）来自仓库实测，复现命令写在对应文档里。
- 每个改动一次提交，标题英文、正文中文。
