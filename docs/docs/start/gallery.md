# 界面截图

全部界面由 OML 描述，改源码就能改外观。下面这些都是刚构建出来的出厂状态：深色主题、
Windows 布局，桌面图标是新建时种下的那几个，外加手动加的快捷方式。

## 桌面

图标就是 `~/Desktop` 里的真实文件。双击打开，拖到哪它就在哪，右键能新建快捷方式。

![桌面](../assets/screenshots/desktop.jpg)

## 应用

<div class="grid cards" markdown>

-   ![文件管理器](../assets/screenshots/files.jpg)

    ---

    **文件管理器** — 侧栏、面包屑、真实文件树

-   ![IDE](../assets/screenshots/ide.jpg)

    ---

    **IDE** — 文件树、标签页、语法高亮、输出面板

-   ![终端](../assets/screenshots/terminal.jpg)

    ---

    **终端** — `fastfetch` 读的是系统自己的品牌文件

</div>

## 开始菜单

左边是全部应用，右边是常用目录、最近文件，最下面是搜索和运行入口。

![开始菜单](../assets/screenshots/start-menu.jpg)

## 浅色主题

同一份代码，换主题不换布局。界面上每个开关都直接写进 `localStorage`。

![浅色主题](../assets/screenshots/light.jpg)

## macOS 布局

菜单栏、红绿灯、程序坞。同一个应用的多个窗口在程序坞里合并成一个图标。

![macOS 布局](../assets/screenshots/macos.jpg)
