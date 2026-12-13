# Oriel System

一个跑在浏览器里的桌面系统。窗口、应用、文件都在同一套虚拟文件系统里；桌面自己的界面与逻辑，用它自带的两门语言写。

名字取自 **oriel** —— 建筑上向外凸出的那扇窗。全称 **Oriel System**，缩写仍是 **OS**。

![桌面](docs/docs/assets/screenshots/desktop.jpg)

## 它是什么

- 纯前端。没有自己的后端；唯一的网络请求是云端备份，你在设置里点备份时才发。`pnpm build` 出的 `dist/` 是静态文件，放哪都能跑。
- 有自己的文件系统（内存 + IndexedDB）。源码分两层：`/usr/src` 是构建时的仓库快照，改了不生效；`/usr/share` 是可改的运行副本，改完刷新就生效。
- 界面不是模板：任务栏、开始菜单、通知中心都是 `shell.oml` 里的标签，行为在 `shell.osl` 里。
- 外观能改：`/usr/share/user.css` 排在系统样式之后，不用 `!important`，保存即重绘，删掉就回退。
- 解析器可换：`sys.setFrontEnd("osl")` 之后，所有解释器改用 OSL 写的自举解析器。默认是 TypeScript 那份，快两个数量级。
- 执行可换：`sys.setBackend("compile")` 之后，新建的窗口跑编译出的 JS，纯算术快约 40 倍。解释器留着做差分基准，仍是默认。

## 长什么样

两套布局（Win / mac）、两套主题（深色 / 浅色），是同一份代码换壳。下面两张是同一台机器。

| IDE | mac 风格 |
| --- | --- |
| ![IDE](docs/docs/assets/screenshots/ide.jpg) | ![mac](docs/docs/assets/screenshots/macos.jpg) |

更多在 [docs/docs/assets/screenshots/](docs/docs/assets/screenshots/)。

## 自带应用

开始菜单里 15 个；另有三个隐藏窗口（编辑器、预览、运行）由别处调起。

| 应用 | 做什么 |
| --- | --- |
| 文件管理器 | 浏览 VFS，新建、重命名、删除、打开 |
| 终端 | 命令、管道、脚本；`fastfetch` `ls` `cat` `open` |
| IDE | 资源管理器、语法高亮、F5 运行 OSL，带输出面板 |
| 便签 | Markdown 笔记与文本编辑，存在 `~/Documents/Notes` |
| 任务 | 待办清单，存 `~/Documents/tasks.json` |
| 日历 | 月视图，日期来自 `time` 命名空间 |
| 时钟 | 指针表盘、数字读数、秒表 |
| 图片查看器 | 看 VFS 里的图片，可缩放 |
| 语言文档 | 系统内的 OSL / OML 参考，读 `/usr/share/doc` |
| 系统监视器 | 窗口列表与文件系统占用 |
| 日志 | 内核环形缓冲的日志查看器 |
| 设置 | 外观、系统、存储 |
| 计算器 | 四则运算与历史 |
| 关于 | 版本、构建号、致谢 |
| 示例应用 | `hello`，一对最小的 OML + OSL，抄它起步 |

## 快捷键

| 键 | 动作 |
| --- | --- |
| `Ctrl + Space` | 开始菜单 |
| `Ctrl + Alt + T` | 终端 |
| `Ctrl + Alt + I` | IDE |
| `Alt + F2` | 运行 |
| `Ctrl + ,` | 设置 |
| `Alt + Tab` | 切窗口（加 `Shift` 反向） |
| `Ctrl + M` | 最小化当前窗口 |
| `Ctrl + W` / `Alt + F4` | 关窗 |

IDE 里另有 `Ctrl + S` 保存、`F5` 运行、`Ctrl + P` 快速打开、`Ctrl + B` 收起资源管理器。

## 两门语言

**OSL** —— 缩进敏感、同步执行的脚本语言。没有 async，读文件直接拿返回值。

```osl
class Counter:
    fn init(start):
        self.n = start

    fn bump(by = 1):
        self.n += by
        return self.n

let c = Counter(10)
for i in range(3):
    print(f"n = {c.bump()}")
```

**OML** —— XML 方言。标签是组件，属性值是 OSL 表达式，`{...}` 每次刷新重新求值。
一个应用就是一对文件：`.osl` 写逻辑，`.oml` 写界面。

```osl
let count = 0

fn bump():
    count += 1
    refresh()

fn reset():
    count = 0
    refresh()
```

```xml
<Window title="Demo" icon="sparkles">
  <VBox pad="18" gap="12">
    <Label text="点了 {count} 次"/>
    <HBox>
      <Button icon="plus" text="加一" variant="primary" onclick="bump()"/>
      <Button text="清零" onclick="reset()"/>
    </HBox>
  </VBox>
</Window>
```

完整语法在 [docs/docs/osl/](docs/docs/osl/01-overview.md) 与 [docs/docs/oml/](docs/docs/oml/01-overview.md)，系统里的语言文档应用是同一份内容。

## 能改什么

桌面在跑的时候就能改，不用重新构建：

1. **换配色** —— 打开 `/usr/share/user.css`，写 `:root { --accent: #ff9f45; }` 或 `body[data-theme="light"] { --radius: 2px; }`，保存即生效。写坏了删掉就回退。
2. **改桌面** —— `/usr/share/os/shell.oml` 是任务栏与开始菜单的结构，`shell.osl` 是行为。改完刷新页面。
3. **改应用** —— `/usr/share/apps/<id>/` 下每个应用一对文件，改完关掉窗口重开。想从头写，抄 `hello`。

改坏了不会开不了机：挂载失败会自动回退到出厂版本，并弹一条通知。升级也只更新你没动过的文件，手改的留着。这些规则写在 [docs/docs/system-source.md](docs/docs/system-source.md)。

## 运行

```bash
pnpm install
pnpm dev      # http://127.0.0.1:5173
pnpm check    # 类型检查 + 语言验收 + 编译器差分 + manifest 测试
pnpm build    # 产出 dist/
```

首次打开会弹出 `welcome.md`。

## 结构

宿主 TypeScript 只做四件事：解释、渲染、存文件、管窗口。其余都是跑在它上面的系统内容。

| 层 | 语言 | 行数 | 职责 |
| --- | --- | --- | --- |
| 宿主 | TypeScript | ~12.2k | 解释器与编译后端、OML 渲染器、VFS、窗口管理、内核 |
| 系统逻辑 | OSL | ~6.3k | 外壳与各应用的行为 |
| 界面 | OML | ~1.6k | 全部布局与控件 |
| 样式 | CSS | ~2.7k | 渲染层，另有用户样式表放在 VFS |

启动是一条直线：bundle 里的源码在启动时写进 VFS，应用从 VFS 读自己的 `.oml` / `.osl`，解释执行，挂到窗口上；一次事件之后整窗重新求值。

```
src/
  osl/        词法、解析、解释器、编译器、内建库、自举解析器
  oml/        解析、组件、渲染器、浮层
  core/       内核：VFS、窗口管理、设置、系统文件清单、品牌
  system/     外壳（shell.osl / shell.oml）、对话框、菜单
  apps/       各应用，每个一对 .oml + .osl；hello 是模板
  shell/      终端：命令实现与行编辑
  ui/         图标、拖拽、高亮、用户样式表
  styles/     四份系统样式表
  i18n/       中英文语言包
  docs/       系统内的语言参考，构建时进 VFS
  assets/     SVG 图标
docs/         MkDocs 文档站（mkdocs.yml 在里面，内容在 docs/docs/）
tests/        语言验收、编译器差分、manifest 与用户样式测试
tools/        osl-devkit：token 导出、AST 比对、基准
```

## 文档

文档站用 MkDocs + Material，源码在 `docs/`。从 [docs/docs/index.md](docs/docs/index.md) 进。按问题找：

| 想知道 | 去哪看 |
| --- | --- |
| 语言怎么写 | [OSL](docs/docs/osl/01-overview.md)、[OML](docs/docs/oml/01-overview.md) |
| 应用怎么做的 | [IDE](docs/docs/apps/ide.md)、[小应用与设置](docs/docs/apps/utilities.md) |
| 系统文件怎么进 VFS、升级怎么不冲掉改动 | [源码链路](docs/docs/system-source.md) |
| 新版本怎么到用户手上 | [分发与更新](docs/docs/distribution.md) |
| 自举与编译后端 | [自举与编译](docs/docs/bootstrap.md) |
| 接下来先做什么 | [编码计划](docs/docs/plan.md) |
| 1.0 → 1.1 变了什么 | [从 1.0 到 1.1](docs/docs/migration-1.1.md) |

本地预览要装 `mkdocs-material`，然后在 `docs/` 里跑 `mkdocs serve`，构建用 `mkdocs build`。

## 状态

1.1 "Origin"，构建号 23。单人项目，定位是玩具系统：认真对待「可修改」，但不假装自己能当生产环境。

已知边界：没有进程调度（`every` 基于 `setInterval`，`sleep` 会卡住那个窗口）；解释器有步数与递归上限；终端没有备用屏幕缓冲；只有中英两套语言。

## License

[MIT](LICENSE) © 2026 Cyberexplorer
