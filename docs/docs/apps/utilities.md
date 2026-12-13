# 小应用与设置项

这四个应用都很小，但都在真实读写文件系统和系统状态 —— 它们不是演示，是日常会用到的东西。

## Tasks（任务）

- 数据存在 `~/Documents/tasks.json`，用 `fs.readJson` / `fs.writeJson` 读写。
- 能新增、勾选、删除、清除已完成；三个筛选：待办 / 全部 / 已完成。
- 每行右侧的圆点表示优先级：`high` 红、`normal` 强调色、`low` 灰。
- 回车直接添加，不用点按钮。

```osl
items.append({"id": seq, "title": title, "done": False, "priority": "normal"})
fs.writeJson(file, items)
```

## Clock（时钟）

- 左边是纯 CSS 画的表盘：12 个刻度 + 三根指针，靠 `transform: rotate(deg)` 驱动。
- 右边是数字时间、本地化日期和秒表。
- `every(200, tick)` 每秒刷五次；秒表算的是时间戳差值，不累加定时器的误差。

## Preview（Markdown 预览）

- 列出 `~/Documents` 下的 `.md` / `.txt`。
- 词法级 Markdown：`#` 标题、`-` 列表、`---` 分隔线、代码块。
- 行内的 `**` 和反引号会被去掉 —— OML 的 Label 不支持行内混排样式。
- 默认打开 `welcome.md`。

## Logs（系统日志）

内核维护一个 400 条的环形缓冲，记录四类事件：

| 级别 | 来源 |
| --- | --- |
| `system` | 启动 |
| `app` | 应用打开 / 关闭 |
| `error` | 应用脚本异常、`runScript` 失败 |
| `notice` | 系统通知 |

应用也可以自己写：`sys.log("info", "hello")`。

## 桌面与窗口

这部分不属于某个应用，是外壳的行为，但都是能看见、能改的。

**桌面图标可拖。** 坐标写进 `~/.config/desktop-layout.json`，刷新后保持。图标绝对定位，
按下记抓取偏移、移动改坐标、松手落盘。网格吸附是个开关（设置项 `deskSnap`）：开启时按
"图标宽 + 46 / 图标高 + 54"的步长对齐；关闭后随便摆，右键"对齐到网格"能再吸回去。
"整理图标"清空布局，回到自动排列。

**Windows 任务栏。** 固定项来自设置 `pinned`。右键开始菜单里的应用可以固定/取消固定；
右键任务栏按钮可以关窗口或新建窗口。同一个应用的多个窗口合并成一个按钮，右上角显示数量；
点击在窗口之间循环，只有单窗口时点当前窗口才最小化；中键点图标直接新建窗口；按钮能拖着排序。

**macOS 程序坞。** 固定项来自 `dockPinned`，右键可保留/移除。最小化的窗口作为独立条目
出现在右侧；未固定但正在运行的应用也会临时出现。

**系统源码入口。** `/usr/share/os/` 是外壳自己的 OSL/OML，`/usr/share/apps/<id>/` 是每个
应用的源码，`/usr/share/i18n/*.json` 是语言包 —— 文件管理器侧栏都有入口。

**窗口预览。** 鼠标停在任务栏/程序坞的分组按钮上，会列出该应用所有窗口；点条目切换，
`+` 新建。移开 180 毫秒自动收起。

**运行窗口。** `Alt + F2`、开始菜单右栏的"运行…"、桌面右键都能打开。输应用名会列出应用，
输路径会列出文件夹；回车执行，↑↓ 选择，`Esc` 关闭。

**应用注册表。** `/etc/apps.json` 是应用清单，每条可以覆盖 `name / icon / hidden`。
**窗口尺寸写在应用自己的 OML 根元素上**：`<Window width height min-width min-height>`。
改完运行 `sys.reloadApps()` 生效，刷新页面也会重新加载。

**其他细节。** 电量来自 `navigator.getBattery()`（含充电状态），网络来自 `navigator.onLine`；
音量滑块写设置并影响提示音；双击标题栏最大化/恢复，有 0.2 秒过渡；macOS 绿灯进真全屏
（隐藏菜单栏、程序坞、任务栏），再点或按 `Esc` 退出；红绿灯悬停显示 ×、−、+ 符号；
文件管理器 `Ctrl + L` 或双击面包屑切换成可编辑路径。

## 这些能力都能在 OSL 里调

```osl
sys.runScript(code, "/home/user/test.osl")   # → { ok, output, error }
sys.log("info", "custom event")
let rows = sys.logs(50)                      # [{ id, time, level, message }]
sys.clearLogs()
let m = sys.metrics()                        # { windows, apps, files, bytes, logs, uptime }
let b = sys.battery()                        # { supported, level, charging, … }
sys.network()                                # 在线状态
sys.volume() / sys.setVolume(40)             # 音量 0–100
sys.viewport()                               # { width, height } 工作区尺寸
ui.chooseImage(fn(dataUrl): …)               # 原生图片选择器

let hits = fs.search("/home/user", "osl", 20)  # 递归按文件名搜索

win.move(120, 80)
win.center()
```

## 设置项一览

设置存进 `localStorage` 的 `os.settings.v1`，缺字段自动回落到默认值。

| 分类 | 设置 | 存储键 | 影响 |
| --- | --- | --- | --- |
| 外观 | 主题 | `theme` | `body[data-theme]` |
| 外观 | 强调色 | `accent` | `--accent` |
| 外观 | 壁纸 | `wallpaper` | `.wall-*` 类 |
| 外观 | 界面语言 | `lang` | 词条切换 |
| 外观 | 系统风格 | `style` | `body[data-style]` |
| 桌面 | 图标大小 | `deskIconSize` | 桌面图标尺寸（36/44/52） |
| 桌面 | 任务栏位置 | `taskbarTop` | `body[data-taskbar]` |
| 桌面 | 透明效果 | `transparency` | `body.no-blur` |
| 桌面 | 窗口动画 | `animations` | `body.no-anim` |
| 时钟 | 24 小时制 | `clock24` | 任务栏时钟 |
| 时钟 | 显示秒 | `clockSeconds` | 任务栏时钟 |
| 时钟 | 每周起始日 | `weekStart` | 日历首列 |
| 文件 | 显示隐藏文件 | `showHidden` | 文件管理器、IDE |
| 文字 | 终端字号 | `termFont` | `--term-font` |
| 文字 | 编辑器字号 | `codeFont` | `--code-font` |
| 通知 | 桌面通知 | `notifications` | `kernel.notify` |

!!! tip "改设置不用进设置面板"

    任何脚本里 `sys.setSetting("theme", "light")` 都等价于点界面上的开关。写截图脚本、
    做演示、跑回归，这样比点按钮快得多。

---

系统层面的东西在下一组：[源码链路](../system-source.md)。
