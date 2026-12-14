# 绑定

把变量放进界面、让控件与变量同步、以及 `if` 和 `visible` 的区别。
事件在[事件](03a-events.md)，列表在[列表](03b-lists.md)。

## 插值

=== "基本"

    ```xml
    <Label text="共 {count} 个文件"/>
    <Label text="{title}"/>
    <Icon name="{item.icon}" size="18"/>
    ```

    `{expr}` 求值后按 OSL 的字符串化规则拼进去。

=== "花括号"

    想输出真的花括号，写两遍：

    ```xml
    <Label text="模板写作 {{name}}"/>
    ```

    嵌套花括号、字符串里的花括号都能正确匹配：

    ```xml
    <Label text="{t('{0} 项', count)}"/>
    ```

## 属性绑定

| 属性 | 行为 |
| --- | --- |
| `text` | 内容。`Button` 写进 `.btn-text`，其余写进元素本身 |
| `class` | 与初始 class 合并，可带插值 |
| `style` | 与初始内联样式合并，每次刷新重算 |
| `title` / `placeholder` | 提示文本 / 占位符 |
| `disabled` | 布尔，置灰控件 |
| `value` / `checked` | 单向回填控件状态 |
| `bind` | 双向绑定到变量 |
| 其他 | 没有特殊语义的，直接 `setAttribute` |

## if 与 visible

两者的差别是"卸不卸载"：

```xml
<Modal if="{open}">…</Modal>           <!-- 关掉即卸载，状态一起没 -->
<Panel visible="{expanded}">…</Panel>  <!-- 只是藏起来，状态留着 -->
```

- `if` 为假时子树不求值、不绑事件、不占内存，适合弹窗和分页。
- `visible` 只是隐藏，适合需要保留输入内容或滚动位置的面板。

!!! warning "用 if 藏面板，用户输入会丢"

    这是 1.1 的行为变化。做成"展开 / 收起"的侧栏如果用了 `if`，收起来再展开，里面的
    输入框就空了。需要保留请换 `visible`。

## 双向绑定

```xml
<Input bind="query" oninput="doSearch()"/>
<TextArea bind="text"/>
<Switch bind="animations" onchange="applyAnimations()"/>
<Slider bind="volume" min="0" max="100"/>
```

`bind` 要求变量已经用 `let` 声明。它做两件事：控件变了写回变量；刷新时把变量值填回控件。

填回去时先比较，值一样就不碰控件 —— 所以打字时光标不会跳。这也是为什么列表里要写 `key`，
见[列表](03b-lists.md)。

## 属性值的三种形态

| 写法 | 结果 |
| --- | --- |
| `{expr}` | 取表达式值，保持原始类型 |
| `"文本 {expr}"` | 字符串插值 |
| `"纯文本"` | 当成翻译键，见 [多语言](05-i18n.md) |

!!! note "类型不会被字符串化"

    `visible="{open}"`、`value="{percent}"` 传给控件的是布尔和数字，不是 `"true"` 和 `"42"`。
