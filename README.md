# Oriel System

一个跑在浏览器里的桌面系统。窗口、应用、文件都在同一套虚拟文件系统里；桌面自己的界面与逻辑，用它自带的两门语言写。

名字取自 **oriel** —— 建筑上向外凸出的那扇窗。全称 **Oriel System**，缩写仍是 **OS**。

![桌面](docs/screenshots/desktop.jpg)

## 它是什么

- 纯前端。没有后端，运行时也不发网络请求；`pnpm build` 出的 `dist/` 是静态文件，放哪都能跑。
- 有自己的文件系统（内存 + IndexedDB）。源码分两层：`/usr/src` 是构建时的仓库快照，改了不生效；`/usr/share` 是可改的运行副本，改完刷新就生效。
- 界面不是模板：任务栏、开始菜单、通知中心都是 `shell.oml` 里的标签，行为在 `shell.osl` 里。
- 外观能改：`/usr/share/user.css` 排在系统样式之后，不用 `!important`，保存即重绘，删掉就回退。
- 解析器可换：`sys.setFrontEnd("osl")` 之后，所有解释器改用 OSL 写的自举解析器。默认是 TypeScript 那份，快两个数量级。
- 执行可换：`sys.setBackend("compile")` 之后，新建的窗口跑编译出的 JS，纯算术快约 40 倍。解释器留着做差分基准，仍是默认。

## 为什么这样写

只有一条：**把「操作系统」做成能打开、能改、改完立刻生效的东西。**

| 决定 | 后果 |
| --- | --- |
| 界面与逻辑都用自制语言写，宿主只解释与渲染 | 改桌面不用碰 TypeScript，文件管理器里就能改 |
| 系统文件进 VFS，用内容哈希记录「改没改过」 | 升级只更新没动过的文件，手改的留着 |
| 事件后整窗全量刷新，不做依赖追踪 | 心智模型简单、行为可预测；代价是性能上限 |

取舍细节见 [docs/system-source.md](docs/system-source.md) 与 [文档索引](docs/README.md)。

## 运行

```bash
pnpm install
pnpm dev      # http://127.0.0.1:5173
pnpm check    # 类型检查 + 语言验收 + 编译器差分 + manifest 测试
pnpm build    # 产出 dist/
```

首次打开会弹出 `welcome.md`。常用键：`Ctrl + Space` 开始菜单，`Ctrl + Alt + T` 终端，`Alt + Tab` 切窗口，`Alt + F4` 关窗口。

## 结构

宿主 TypeScript 只做四件事：解释、渲染、存文件、管窗口。其余都是跑在它上面的系统内容。

| 层 | 语言 | 行数 | 职责 |
| --- | --- | --- | --- |
| 宿主 | TypeScript | ~12.2k | 解释器与编译后端、OML 渲染器、VFS、窗口管理、内核 |
| 系统逻辑 | OSL | ~6.3k | 外壳与 17 个应用的行为 |
| 界面 | OML | ~1.6k | 全部布局与控件 |
| 样式 | CSS | ~2.7k | 渲染层，另有用户样式表放在 VFS |

两门语言：

- **OSL** —— 缩进敏感的脚本语言，接近 Python。有闭包、类、异常、模块和标准库。
- **OML** —— XML 方言，属性值是 OSL 表达式，`{...}` 每次刷新重新求值。

参考在 [docs/osl/](docs/osl/01-overview.md) 与 [docs/oml/](docs/oml/01-overview.md)；系统里的 **Language Docs** 应用是同一份内容。

## 目录

```
src/
  osl/        词法、解析、解释器、编译器、内建库、自举解析器
  oml/        解析、组件、渲染器、浮层
  core/       内核：VFS、窗口管理、设置、系统文件清单、品牌
  system/     外壳（shell.osl / shell.oml）、对话框、菜单
  apps/       17 个应用，每个一对 .oml + .osl；hello 是模板
  shell/      终端：命令实现与行编辑
  ui/         图标、拖拽、高亮、用户样式表
  styles/     四份系统样式表
  i18n/       中英文语言包
  docs/       系统内的语言参考，构建时进 VFS
  assets/     SVG 图标
docs/         语言、平台与设计文档
tests/        语言验收、编译器差分、manifest 与用户样式测试
tools/        osl-devkit：token 导出、AST 比对、基准
```

## 文档

从 [docs/README.md](docs/README.md) 进。按问题找：

| 想知道 | 去哪看 |
| --- | --- |
| 语言怎么写 | [docs/osl/](docs/osl/01-overview.md)、[docs/oml/](docs/oml/01-overview.md) |
| 应用怎么做的 | [docs/apps/ide.md](docs/apps/ide.md)、[docs/apps/utilities.md](docs/apps/utilities.md) |
| 系统文件怎么进 VFS、升级怎么不冲掉改动 | [docs/system-source.md](docs/system-source.md) |
| 新版本怎么到用户手上 | [docs/distribution.md](docs/distribution.md) |
| 自举与编译后端 | [docs/bootstrap.md](docs/bootstrap.md) |
| 1.0 → 1.1 变了什么 | [docs/migration-1.1.md](docs/migration-1.1.md) |

## 状态

1.1 "Origin"，构建号 23。单人项目，定位是玩具系统：认真对待「可修改」，但不假装自己能当生产环境。

已知边界：没有进程调度（`every` 基于 `setInterval`，`sleep` 会卡住那个窗口）；解释器有步数与递归上限；终端没有备用屏幕缓冲；只有中英两套语言。

## License

[MIT](LICENSE) © 2026 Cyberexplorer
