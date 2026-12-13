# Oriel System

一个跑在浏览器里的桌面系统。窗口、应用、文件都在同一套虚拟文件系统里，而桌面本身的界面与逻辑，是用它自己的两门语言写的。

名字取自 **oriel** —— 建筑上向外凸出的那扇窗。全称 **Oriel System**，缩写仍是 **OS**。

![桌面](docs/screenshots/desktop.jpg)

## 它是什么

- 纯前端，没有后端，也没有运行时的网络请求。`pnpm build` 出来的 `dist/` 是纯静态文件，放到任意静态托管（或本机任意 http 服务器）即可运行。
- 有自己的文件系统（内存 + IndexedDB），源码分两层放在里面：
  `/usr/src` 是构建时的**仓库快照**（TypeScript、CSS 和 OSL 全都在，只读，改了不生效，
  要重新构建）；`/usr/share` 是**可改的运行副本**（改完刷新即生效）。
- 界面不是写死的模板：任务栏、开始菜单、通知面板都是 `shell.oml` 里的标签，交互逻辑在 `shell.osl` 里。
- 外观也是开放的：`/usr/share/user.css` 加载在所有系统样式之后，写什么赢什么，
  不需要 `!important`，保存即重绘，删掉就回退。窗口带 `data-app`，可以只改一个应用。
- 解析器可以换：`sys.setFrontEnd("osl")` 之后，所有解释器都用 OSL 写的自举解析器解析 OSL
  （IDE 输出面板有个复选框可以单次试）。默认仍是 TypeScript 那个，快两个数量级。
- 执行后端也可以换：`sys.setBackend("compile")` 之后新建的窗口跑生成的 JS 而不是逐节点解释，
  纯算术快 40 倍、解析快 13 倍。默认仍是解释执行，语义由差分测试守着。

## 为什么这样写

这个项目的取向只有一条：**把"操作系统"做成能打开、能改、改完立刻生效的东西。**

由此推出三个决定：

| 决定 | 后果 |
| --- | --- |
| 界面与逻辑全部用自制语言写，宿主只做解释与渲染 | 改桌面不用碰 TypeScript，文件管理器里就能改 |
| 系统文件装进 VFS，用内容哈希记录"你改过没有" | 升级会更新没动过的文件，保留手改过的 |
| 事件后整窗全量刷新，不做依赖追踪 | 心智模型简单、行为可预测；代价是性能上限 |

细节与取舍见 [docs/system-source.md](docs/system-source.md) 与[文档索引](docs/README.md)。

## 运行

```bash
pnpm install
pnpm dev        # http://127.0.0.1:5173
pnpm check      # 类型检查 + 语言验收 + manifest 测试
pnpm build      # 产出 dist/
```

首次打开会弹出 `welcome.md`。`Ctrl + Space` 是开始菜单，`Ctrl + Alt + T` 开终端。

## 结构

宿主 TypeScript 提供四样东西：解释器、渲染器、文件系统、窗口管理。其余都是跑在它上面的系统内容。

| 层 | 语言 | 行数 | 职责 |
| --- | --- | --- | --- |
| 宿主 | TypeScript | ~11.5k | OSL 解释器、OML 渲染器、VFS、窗口管理、内核 |
| 系统逻辑 | OSL | ~6.4k | 外壳与各应用的行为 |
| 界面 | OML | ~1.6k | 全部布局与控件结构 |
| 样式 | CSS | ~2.7k | 纯渲染层，不算 Oriel 源码 |

两门语言：

- **OSL** — 缩进敏感的脚本语言，语法接近 Python。有闭包、类、异常、模块。
- **OML** — XML 方言，属性值是 OSL 表达式。`{...}` 每次刷新重新求值。

语言参考见 [docs/README.md](docs/README.md)，系统内也有同样内容的 **Language Docs** 应用。

## 目录

```
src/
  osl/        语言实现：词法、解析、解释器、内建库
  oml/        界面实现：解析、组件、渲染器、浮层
  core/       内核：VFS、窗口管理、设置、系统文件清单
  system/     外壳（shell.osl / shell.oml）与对话框
  apps/       各应用，每个是一对 .oml + .osl
  shell/      终端：命令实现与行编辑
  styles/     四份样式表
  assets/     内联 SVG 图标与壁纸
docs/         语言、平台与设计文档
tests/        语言验收与 manifest 测试
tools/        语言开发工具（token 导出、AST 比对、基准）
```

## 文档

| 文档 | 讲什么 |
| --- | --- |
| [docs/README.md](docs/README.md) | 全部文档的索引 |
| [docs/system-source.md](docs/system-source.md) | 系统源码如何从 bundle 进 VFS，升级如何不覆盖手改 |
| [docs/distribution.md](docs/distribution.md) | 分发与更新：为什么 bundle 是发行单元，网络该做什么 |
| [docs/bootstrap.md](docs/bootstrap.md) | 用 OSL 写 OSL：自举与编译后端的计划 |
| [docs/migration-1.1.md](docs/migration-1.1.md) | 1.0 → 1.1 的行为变化 |

## 状态

1.1 "Origin"，构建号 23。单人项目，定位是玩具系统 —— 它认真对待"可修改"，但不假装自己是生产环境。

已知边界：没有进程调度（`every` 基于 `setInterval`，`sleep` 会阻塞该窗口）、解释器有步数与递归上限、终端没有备用屏幕缓冲、只有中英两套语言包。更细的取舍写在 docs 的设计文档里。

## License

[MIT](LICENSE) © 2026 Cyberexplorer
