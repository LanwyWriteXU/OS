# 绑定与事件

界面"活"起来靠三件事：把变量显示出来（插值）、把用户的动作接住（事件）、
把列表画出来（For）。这页依次讲。

## 插值：把变量放到界面上

```xml
<Label text="共 {count} 个文件"/>
<Label text="{title}"/>
<Icon name="{item.icon}" size="18"/>
```

`{expr}` 会被求值，然后按 OSL 的字符串化规则拼进去。

想输出真的花括号，写两遍：

```xml
<Label text="模板写作 {{name}}"/>
```

花括号可以嵌套，字符串里的花括号也不会把解析器搞乱：

```xml
<Label text="{t('{0} 项', count)}"/>
```

## 属性绑定

| 属性 | 行为 |
| --- | --- |
| `text` | 内容。`Button` 写进 `.btn-text`，其余写进元素本身 |
| `class` | 与初始 class 合并，可以带插值 |
| `style` | 与初始内联样式合并，每次刷新重算 |
| `title` / `placeholder` | 提示文本 / 占位符 |
| `if` | 条件为假时**卸载**整棵子树 |
| `visible` | 条件为假时设 `hidden`，元素还在 DOM 里 |
| `disabled` | 布尔，置灰控件 |
| `value` / `checked` | 单向回填控件状态 |
| `bind` | 双向绑定到变量 |
| 其他 | 没有特殊语义的，直接 `setAttribute` |

### if 和 visible 差在哪

```xml
<Modal if="{open}">…</Modal>           <!-- 关掉就卸载，状态一起没 -->
<Panel visible="{expanded}">…</Panel>  <!-- 只是藏起来，状态留着 -->
```

`if` 为假时，子树不求值、不绑事件、不占内存，适合弹窗和分页。
`visible` 只是隐藏，适合需要保留输入内容或滚动位置的面板。

!!! warning "用 if 藏面板，用户输入会丢"

    这是 1.1 的行为变化：`if` 是真的挂载/卸载。做成"展开/收起"的侧栏如果用了 `if`，
    收起来再展开，里面的输入框就空了。要保留请换 `visible`。

## 事件

```xml
<Button onclick="count += 1"/>
<Button onclick="removeItem(item.id); refresh()"/>
<Input oninput="doSearch()" onkeydown="onKey(event)"/>
```

事件属性的值是**语句块**，不是表达式 —— 多条语句用换行或 `;` 隔开，跟写普通 OSL 一样。

事件对象 `event` 上能拿到：

| 字段 | 说明 |
| --- | --- |
| `type` | 事件名 |
| `key` `code` | 键盘事件 |
| `value` `checked` | 目标控件的值 |
| `x` `y` | 视口坐标（`clientX` / `clientY`） |
| `shift` `ctrl` `meta` `alt` | 修饰键 |
| `target` | DOM 元素，可以调 `closest(selector)` |
| `prevent()` `stop()` | 阻止默认行为 / 阻止冒泡 |

处理完之后会自动刷新一次，不用手动调 `refresh()`。手动加上也不会出错，只是多刷一遍。

## 双向绑定

```xml
<Input bind="query" oninput="doSearch()"/>
<TextArea bind="text"/>
<Switch bind="animations" onchange="applyAnimations()"/>
<Slider bind="volume" min="0" max="100"/>
```

`bind` 的前提是变量已经用 `let` 声明过。它同时做两件事：控件变了写回变量，刷新时把
变量值填回控件。填回去时会先比较 —— 值一样就不碰控件，所以打字时光标不会跳。

## For：画列表

```xml
<For each="items" as="item" index="i">
  <HBox class="row" onclick="pick(i)">
    <Icon name="{item.icon}" size="18"/>
    <Label text="{item.name}" flex="1"/>
  </HBox>
</For>
```

| 属性 | 默认值 | 说明 |
| --- | --- | --- |
| `each` | `[]` | 表达式，列表或字典（字典遍历值） |
| `as` | `item` | 每一项的变量名 |
| `index` | `i` | 下标变量名 |
| `key` | 无 | 唯一标识表达式，例如 `item.id` |

### 为什么值得写 key

带了 `key`，刷新时走**增量对齐**：

- 相同的 key 复用原来的 DOM，只更新绑定；
- 新增的 key 只建新行；
- 消失的 key 移除对应节点。

结果就是列表里的输入框不会每帧丢焦点，滚动位置也不会跳。

```xml
<For each="entries" as="f" key="f.path">
  <Input bind="f.note"/>
</For>
```

不带 `key` 时按数据签名（整个列表序列化的结果）判断要不要重建：数据一变就整体重建，
适合纯展示的列表。

key 会被转成字符串，必须唯一 —— 重复的 key 会让后面的行覆盖前面的。

!!! tip "列表里有点击、输入、滚动，就该有 key"

    判断标准很简单：这行会不会被用户操作。只读的表格可以不要 key，文件列表、
    待办清单、标签页一定要。

## 纯文本节点

```xml
<Label>
  第一行
  第二行
</Label>
```

文本节点里**有换行**的会被 `trim()`，没换行的原样保留。所以按格式化缩进写不会在界面上
留下多余空格；代价是没法用纯空白节点表达刻意的前导空格，那种情况请用 `text` 属性。

## 常见错误

| 现象 | 原因 |
| --- | --- |
| `Name 'x' is not defined` | 绑定里用了没声明的变量 |
| 列表每帧重建 | 缺 `key`，或 `each` 每次返回新结构 |
| 输入框打字时光标乱跳 | `For` 里缺 `key` |
| 藏起来的面板还在跑逻辑 | 用了 `visible` 而不是 `if` |
| 按钮点了没反应 | `onclick` 里写成了表达式而不是语句块 |

---

接着看：[布局与样式](04-styling.md)。
