# 内置应用

出厂 18 个应用：15 个在开始菜单里，另外 3 个由别处调起（编辑器、预览、运行）。

每个应用都是同一目录下的一对文件 —— `.oml` 写界面，`.osl` 写逻辑。想抄一个起步，看
[hello 模板](tools.md#hello)，64 行，每行都有注释。

<div class="grid cards" markdown>

-   :material-folder-open-outline: **文件管理器**

    浏览整个虚拟文件系统，新建、重命名、删除、打开。

    [:material-arrow-right: 文件管理器](files.md)

-   :material-console: **终端**

    POSIX 风格的命令、管道、重定向，能直接跑 OSL 脚本。

    [:material-arrow-right: 终端](terminal.md)

-   :material-code-tags: **IDE**

    文件树、标签页、语法高亮、运行面板。

    [:material-arrow-right: IDE](ide.md)

-   :material-note-text-outline: **便签**

    Markdown 笔记，存成普通文件。

    [:material-arrow-right: 便签](notes.md)

-   :material-calendar-month-outline: **日历**

    月视图，日期取自系统时间。

    [:material-arrow-right: 日历](calendar.md)

-   :material-clock-outline: **时钟**

    指针表盘、数字读数、秒表。

    [:material-arrow-right: 时钟](clock.md)

-   :material-checkbox-marked-outline: **任务**

    待办清单，支持优先级与筛选。

    [:material-arrow-right: 任务](tasks.md)

-   :material-cog-outline: **设置**

    外观、桌面、时钟、存储、云备份。

    [:material-arrow-right: 设置](settings.md)

-   :material-toolbox-outline: **小工具**

    监视器、日志、计算器、图片查看器、关于、语言文档。

    [:material-arrow-right: 小工具](tools.md)

</div>

## 完整清单

| 应用 | id | 做什么 |
| --- | --- | --- |
| 文件管理器 | `files` | 浏览与整理文件 |
| 终端 | `terminal` | 命令行 |
| IDE | `ide` | 写与运行 OSL |
| 便签 | `notes` | Markdown 笔记 |
| 日历 | `calendar` | 月视图与当天日程入口 |
| 时钟 | `clock` | 表盘、数字时间、秒表 |
| 任务 | `tasks` | 待办清单 |
| 图片查看器 | `viewer` | 看图、缩放、设为壁纸 |
| 系统监视器 | `monitor` | 窗口、进程、占用 |
| 日志 | `logs` | 内核环形缓冲 |
| 设置 | `settings` | 全部系统设置 |
| 计算器 | `calculator` | 四则与函数 |
| 关于 | `about` | 版本、构建号、致谢 |
| 语言文档 | `docs` | 读 `/usr/share/doc` 下的参考 |
| Hello | `hello` | 最小示例应用 |
| 编辑器 | `editor` | 隐藏窗口，由文件打开动作调起 |
| 预览 | `preview` | 隐藏窗口，Markdown / 文本预览 |
| 运行 | `run` | 隐藏窗口，++alt+f2++ 的面板 |

!!! note "打开方式只有一条"

    双击桌面图标、点开始菜单、终端里 `open files`，走的都是 `sys.open(appId)`。
    想让某个文件用指定应用打开，写 `.desktop` 快捷方式或者用运行窗口输路径。
