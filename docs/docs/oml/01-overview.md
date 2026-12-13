# OML 概览

OML（Oriel Markup Language）是描述界面的语言。它是一门 XML 方言：标签是组件，
属性是参数，`{...}` 里是 OSL 表达式。

```xml
<Window title="Demo" icon="app-about">
  <VBox pad="18" gap="12">
    <Title text="Hello, OML"/>
    <Label text="You clicked {count} times"/>
    <HBox>
      <Button icon="plus" text="Add" variant="primary" onclick="count += 1"/>
      <Button text="Reset" onclick="reset()"/>
    </HBox>
  </VBox>
</Window>
```

这段写出来的就是一个能点、能加数的窗口。整个系统里没有一个硬编码控件 —— 任务栏、
开始菜单、设置页、文件管理器，全是这样的文件。[^count]

[^count]: 上面的 `count` 要在同目录的 `.osl` 里用 `let count = 0` 声明过。OML 只负责
    描述"长什么样"，变量从哪来它不关心，也管不了。

## 文档结构

- 有且只有一个根元素，通常是 `<Window>`。
- 支持注释 `<!-- ... -->`、自闭合 `<Icon/>`、实体 `&amp;` `&#x4e2d;`。
- 属性值可以用双引号、单引号，或者干脆不加引号（值里没有空白时）。
- 没有命名空间、没有 DTD 校验、也没有 `<script>` —— 逻辑一律写在 `.osl` 里。

## 一次挂载，之后一直刷新

```
mount(源码, 作用域)
  ├─ parseOml       一次解析成元素树
  ├─ mountElement   给每个标签建好 DOM 骨架
  └─ 收集 update    属性绑定、文本插值、可见性

refresh()
  ├─ 先跑 onRefresh()（如果脚本里定义了）
  ├─ 重新求值全部绑定
  ├─ For 列表按 key 增量更新
  └─ 一帧内合并多次请求
```

刷新是被事件驱动的，这些情况都会触发一次：

- 任意 `on*` 事件处理函数跑完
- 脚本调了 `refresh()` 或 `ui.refresh()`
- 文件系统变了、系统设置变了、窗口增删
- 外壳的 1 秒时钟

这是一套**全量刷新**：脚本只管改变量，不用操心"哪块界面依赖我"。代价是每次刷新都要
把所有 `{...}` 重算一遍，所以绑定里别写昂贵逻辑 —— 要缓存的值在 `onRefresh()` 里算好，
存进变量给绑定用。

!!! tip "什么时候该用 onRefresh"

    `each` 里每次都要过滤、排序的列表最典型。把结果算一次存进变量，让 `<For>` 读变量，
    比在绑定里现场算快得多，也不会因为刷新频繁而重复劳动。

## 表达式怎么求

- 属性值整体是 `{expr}` 时，取表达式的结果，**保持原始类型**（数字还是数字）。
- 属性值里混着文本时（`"共 {n} 项"`），做字符串插值。
- `on*` 事件的值是一段**语句块**，可以写多行，用 `;` 或换行分隔。
- 求值出错不会中断整棵树，只会记进 `ui.errors` 并打印控制台（同一条消息 1.5 秒内只打一次）。

## 不带花括号的文本就是消息 id

这是 OML 最容易被忽略的一条：属性里没有 `{}` 的文本会被当成翻译键。

```xml
<Label text="Files"/>          <!-- 中文环境显示「文件」 -->
<Label text="{appName}"/>      <!-- 动态值不翻译 -->
```

细节在 [多语言](05-i18n.md)。

## 组件就是 DOM

每个标签在 `src/oml/widgets.ts` 里映射到一段固定的 DOM 骨架。比如 `Button` 会建成：

```html
<button class="ui-btn">
  <span class="btn-icon"></span>
  <span class="btn-text"></span>
</button>
```

子节点被追加到组件的 children host：`Modal` 是 `.modal-body`，其余就是元素本身。
改样式时按这套骨架写选择器，比猜类名靠谱。

未知标签不会让界面白屏：控制台给一条警告，然后渲染成 `<div class="oml-标签名">`。
这是刻意的 —— 外壳的 OML 被人改错一个标签，不该导致整个桌面起不来。

---

接着看：[组件](02-widgets.md) —— 有哪些标签可以用。
