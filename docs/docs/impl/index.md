# 实现

这一组讲系统自己是怎么造出来的：源码怎么进内存、升级为什么不冲掉你的改动、新版本怎么送到
用户手上、外壳的窗口与桌面怎么运作，以及语言的自举与编译做到哪一步。

不需要按顺序读。按你关心的问题挑：

<div class="grid cards" markdown>

-   :material-file-tree: **源码怎么进内存**

    构建期打成字符串，启动期写进虚拟文件系统，运行时文件优先。

    [:material-arrow-right: 源码链路](source.md)

-   :material-shield-check-outline: **升级怎么不冲掉改动**

    逐文件哈希判定，改过的一律保留，外壳坏了自动回退出厂版。

    [:material-arrow-right: 覆盖与恢复](upgrade.md)

-   :material-package-variant-closed: **新版本怎么到用户手上**

    三条送达通道、引入网络的三道门槛、应用包该怎么做。

    [:material-arrow-right: 分发与更新](distribution.md)

-   :material-monitor-dashboard: **窗口和桌面**

    图标拖动、任务栏合并、程序坞、窗口预览、运行窗口。

    [:material-arrow-right: 外壳与桌面](shell.md)

-   :material-language-javascript: **语言能描述自己吗**

    四个层级的自举、二十倍税率、编译后端为什么能拿到四十倍。

    [:material-arrow-right: 自举](bootstrap.md)

-   :material-progress-clock: **做到哪一步了**

    S 系列与 C 系列的阶段、验收门限、性能账、风险清单。

    [:material-arrow-right: 阶段与进度](phases.md)

</div>

## 另外两页

- [AST 契约](ast.md)：语法树的字段顺序与键存在规则，自举解析器和编译器共同的输入格式。
- [从 1.0 到 1.1](migration.md)：破坏性变化和新能力，升级前先看这页。

## 读这组之前

需要先知道系统由哪三层组成、两门语言各管什么。没读过的话，先看[快速开始](../start/index.md)。
