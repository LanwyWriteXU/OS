# 组件 · 控件

文本、按钮、输入、开关、图标。布局容器在[布局与容器](02-widgets.md)。

## 文本

| 标签 | 说明 |
| --- | --- |
| `Label` / `Text` | 正文，保留换行（`white-space: pre-wrap`） |
| `Title` | 19px 标题 |
| `Subtitle` | 12px 次级标题 |
| `Muted` | 弱化正文 |
| `Kbd` | 键帽样式 |
| `Badge` | 小圆角标签 |

`Label` 保留换行很好用：一段带 `\n` 的文本直接塞进 `text`，不用拆成多个标签。

## 按钮

=== "普通按钮"

    ```xml
    <Button text="保存" onclick="save()"/>
    <Button text="删除" variant="danger" onclick="drop()"/>
    <Button text="取消" variant="ghost" onclick="close()"/>
    <Button text="不可用" disabled="true"/>
    ```

    | 属性 | 说明 |
    | --- | --- |
    | `text` | 文字 |
    | `icon` | 左侧图标名 |
    | `variant` | `primary` / `danger` / `ghost` |
    | `disabled` | 布尔 |

=== "图标按钮"

    ```xml
    <IconButton icon="plus" title="新建" onclick="create()"/>
    ```

    `title` 是悬停提示，也是无障碍名称，别省。

## 输入

=== "文本"

    ```xml
    <Input bind="query" placeholder="搜索" oninput="search()"/>
    <TextArea bind="body" placeholder="写点什么"/>
    ```

    `Input` 还支持 `type`（`text` / `password` / `number`）与 `disabled`。

=== "选择"

    ```xml
    <Select options="en:English|zh:简体中文" bind="lang" onchange="apply()"/>
    ```

    `options` 是 `值:标签` 用 `|` 分隔的一行字符串。

=== "开关与滑块"

    ```xml
    <Switch bind="clock24" onchange="apply()"/>
    <Checkbox bind="agree" checked="{agree}"/>
    <Slider bind="volume" min="0" max="100" step="5"/>
    ```

=== "展示"

    ```xml
    <Progress value="{percent}"/>
    <Divider/>
    <TerminalView/>
    ```

    `Progress` 的 `value` 是 0–100。`TerminalView` 没有属性，直接内嵌一个终端。

!!! tip "双向要写 bind"

    `bind` 绑到变量：控件改了写回变量，刷新时把变量值填回去。只写 `value` 是单向的 ——
    值会显示，但用户改了什么你不知道。

## 图标

图标名是文件名去掉扩展名：`folder.svg` → `name="folder"`。目录在 `src/assets/icons/`。

```xml
<Icon name="folder" size="18"/>
```

图标以字符串内联，渲染时会给渐变和滤镜的 id 加唯一后缀 —— 同一个图标出现十次也不会互相覆盖。
未知名字会回退成一个占位图标，不会白屏。

## 事件属性

`onclick` `ondblclick` `oncontextmenu` `oninput` `onchange` `onkeydown` `onkeyup`
`onmousedown` `onmouseup` `onmouseenter` `onmouseleave` `onfocus` `onblur` `onsubmit`

命名是 `on` + 小写事件名，跟 DOM 一致，不用查表。写法见 [事件](03a-events.md)。
