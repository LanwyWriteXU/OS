# 内置应用

出厂 18 个应用：15 个在开始菜单里，另外 3 个由别处调起（编辑器、预览、运行）。

每个应用都是同一目录下的一对文件 —— `.oml` 写界面，`.osl` 写逻辑。想抄一个起步，看
[hello 模板](tools.md#hello)，64 行，每行都有注释。

<div class="grid cards" markdown>

-   <img class="os-ico" src="../assets/icons/app-files.svg" alt=""> **文件管理器**

    ---

    浏览整个虚拟文件系统，新建、重命名、删除、打开。

    [打开文档](files.md)

-   <img class="os-ico" src="../assets/icons/app-terminal.svg" alt=""> **终端**

    POSIX 风格的命令、管道、重定向，能直接跑 OSL 脚本。

    [打开文档](terminal.md)

-   <img class="os-ico" src="../assets/icons/app-ide.svg" alt=""> **IDE**

    文件树、标签页、语法高亮、运行面板。

    [打开文档](ide.md)

-   <img class="os-ico" src="../assets/icons/app-notes.svg" alt=""> **便签**

    Markdown 笔记，存成普通文件。

    [打开文档](notes.md)

-   <img class="os-ico" src="../assets/icons/app-calendar.svg" alt=""> **日历**

    月视图，日期取自系统时间。

    [打开文档](calendar.md)

-   <img class="os-ico" src="../assets/icons/app-clock.svg" alt=""> **时钟**

    指针表盘、数字读数、秒表。

    [打开文档](clock.md)

-   <img class="os-ico" src="../assets/icons/app-tasks.svg" alt=""> **任务**

    待办清单，支持优先级与筛选。

    [打开文档](tasks.md)

-   <img class="os-ico" src="../assets/icons/app-settings.svg" alt=""> **设置**

    外观、桌面、时钟、存储、云备份。

    [打开文档](settings.md)

-   <img class="os-ico" src="../assets/icons/app-monitor.svg" alt=""> **小工具**

    监视器、日志、计算器、图片查看器、关于、语言文档。

    [打开文档](tools.md)

</div>

## 完整清单

| 应用 | id | 图标 | 做什么 |
| --- | --- | --- | --- |
| 文件管理器 | `files` | <img class="os-ico os-ico--xs" src="../assets/icons/app-files.svg" alt=""> | 浏览与整理文件 |
| 终端 | `terminal` | <img class="os-ico os-ico--xs" src="../assets/icons/app-terminal.svg" alt=""> | 命令行 |
| IDE | `ide` | <img class="os-ico os-ico--xs" src="../assets/icons/app-ide.svg" alt=""> | 写与运行 OSL |
| 便签 | `notes` | <img class="os-ico os-ico--xs" src="../assets/icons/app-notes.svg" alt=""> | Markdown 笔记 |
| 日历 | `calendar` | <img class="os-ico os-ico--xs" src="../assets/icons/app-calendar.svg" alt=""> | 月视图 |
| 时钟 | `clock` | <img class="os-ico os-ico--xs" src="../assets/icons/app-clock.svg" alt=""> | 表盘、数字时间、秒表 |
| 任务 | `tasks` | <img class="os-ico os-ico--xs" src="../assets/icons/app-tasks.svg" alt=""> | 待办清单 |
| 图片查看器 | `viewer` | <img class="os-ico os-ico--xs" src="../assets/icons/app-image.svg" alt=""> | 看图、缩放、设为壁纸 |
| 系统监视器 | `monitor` | <img class="os-ico os-ico--xs" src="../assets/icons/app-monitor.svg" alt=""> | 窗口、进程、占用 |
| 日志 | `logs` | <img class="os-ico os-ico--xs" src="../assets/icons/app-logs.svg" alt=""> | 内核环形缓冲 |
| 设置 | `settings` | <img class="os-ico os-ico--xs" src="../assets/icons/app-settings.svg" alt=""> | 全部系统设置 |
| 计算器 | `calculator` | <img class="os-ico os-ico--xs" src="../assets/icons/app-calc.svg" alt=""> | 四则与函数 |
| 关于 | `about` | <img class="os-ico os-ico--xs" src="../assets/icons/app-about.svg" alt=""> | 版本、构建号、致谢 |
| 语言文档 | `docs` | <img class="os-ico os-ico--xs" src="../assets/icons/app-docs.svg" alt=""> | 读 `/usr/share/doc` |
| Hello | `hello` | <img class="os-ico os-ico--xs" src="../assets/icons/code.svg" alt=""> | 最小示例应用 |
| 编辑器 | `editor` | <img class="os-ico os-ico--xs" src="../assets/icons/app-editor.svg" alt=""> | 隐藏窗口，由文件打开调起 |
| 预览 | `preview` | <img class="os-ico os-ico--xs" src="../assets/icons/app-preview.svg" alt=""> | 隐藏窗口，Markdown 预览 |
| 运行 | `run` | <img class="os-ico os-ico--xs" src="../assets/icons/app-terminal.svg" alt=""> | 隐藏窗口，++alt+f2++ 面板 |

!!! note "打开方式只有一条"

    双击桌面图标、点开始菜单、终端里 `open files`，走的都是 `sys.open(appId)`。
    想让某个文件用指定应用打开，写 `.desktop` 快捷方式或者用运行窗口输路径。
