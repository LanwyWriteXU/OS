# 组件

标签字典。按用途分了五组，找不到就往上翻一组 —— 组是按"你会怎么想"排的。

所有组件都支持通用属性：`class` `style` `if` `visible` `gap` `pad` `flex` `width` `height`。
下面只列各组件**额外**的关键属性。

## 布局

=== "排列"

    | 标签 | 说明 |
    | --- | --- |
    | `VBox` / `Column` | 纵向排列 |
    | `HBox` / `Row` | 横向排列，默认 `gap: 6px` |
    | `Center` | 居中容器 |
    | `Spacer` | 弹性占位，把两侧元素推开 |

=== "网格与层叠"

    | 标签 | 说明 |
    | --- | --- |
    | `Grid` | 网格，用 `cols` / `rows` 指定列数或模板 |
    | `Stack` | 相对定位容器，子元素层叠 |

    ```xml
    <Grid cols="4" gap="8">
      <For each="items" as="it"><Button text="{it.name}"/></For>
    </Grid>
    ```

    `cols="3"` 展开成 `repeat(3, minmax(0, 1fr))`。也可以写完整 CSS 模板：
    `cols="repeat(auto-fill, minmax(108px, 1fr))"`。

=== "容器与滚动"

    | 标签 | 说明 |
    | --- | --- |
    | `Div` / `Box` | 无样式容器，可挂 `class` 与事件 |
    | `Card` | 带背景、边框、圆角与内边距的卡片 |
    | `Scroll` | 可滚动容器（`overflow: auto`） |

    `HBox` 默认有 6px 间距，是为了相邻按钮不贴在一起。要紧凑排列写 `gap="0"`。

## 容器

| 标签 | 说明 |
| --- | --- |
| `Window` | 应用根容器，撑满窗口主体，纵向排列 |
| `Modal` | 遮罩 + 对话框，子节点进 `.modal-body` |
| `Toolbar` | 横向工具条，带下边框 |
| `StatusBar` | 底部状态条，带上边框 |
| `List` | 纵向列表容器 |

```xml
<Modal title="{title}" icon="{icon}">
  <Label text="{message}"/>
  <Input if="{isPrompt}" bind="value"/>
</Modal>
```

`Modal` 默认点遮罩会关闭，写 `dismiss="false"` 就不关 —— 需要用户必须选一个时用。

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

## 控件

=== "按钮与图标"

    | 标签 | 关键属性 |
    | --- | --- |
    | `Button` | `text` `icon` `variant`（`primary` / `danger` / `ghost`）`disabled` |
    | `IconButton` | `icon` `title` `disabled` |
    | `Icon` | `name` `size` |

=== "文本输入"

    | 标签 | 关键属性 |
    | --- | --- |
    | `Input` | `bind` `value` `placeholder` `type` `disabled` |
    | `TextArea` | `bind` `value` `placeholder` |
    | `Select` | `options="value:label\|value2:label2"` `bind` |

=== "选择与开关"

    | 标签 | 关键属性 |
    | --- | --- |
    | `Checkbox` | `bind` `checked` |
    | `Switch` | `bind` `checked` |
    | `Slider` | `bind` `min` `max` `step` |

=== "展示"

    | 标签 | 关键属性 |
    | --- | --- |
    | `Progress` | `value`（0–100） |
    | `Divider` | 水平分隔线 |
    | `Badge` | 小标签 |
    | `TerminalView` | 内嵌终端，无属性 |

    ```xml
    <HBox>
      <Switch bind="clock24" onchange="applyClock()"/>
      <Progress value="{percent}"/>
      <Select options="en:English|zh:简体中文" bind="lang" onchange="setLang()"/>
    </HBox>
    ```

!!! tip "想双向就写 bind"

    `bind` 绑到变量：控件改了写回变量，刷新时把值填回去。只写 `value` 是单向的 ——
    值会显示，但用户改了什么你不知道。

## 逻辑与图标

=== "For"

    | 标签 | 说明 |
    | --- | --- |
    | `For` | 列表渲染，见 [绑定与事件](03-bindings.md) |

    `For` 不是元素，不产生 DOM，只在父容器里按顺序插入子节点。

=== "图标"

    图标名是文件名去掉扩展名：`folder.svg` → `name="folder"`。目录在 `src/assets/icons/`。

    图标以字符串内联，渲染时给渐变和滤镜 id 加唯一后缀 —— 同一个图标出现十次也不会互相覆盖。

## 事件

`onclick` `ondblclick` `oncontextmenu` `oninput` `onchange` `onkeydown` `onkeyup`
`onmousedown` `onmouseup` `onmouseenter` `onmouseleave` `onfocus` `onblur` `onsubmit`

命名规则是 `on` + 小写事件名，跟 DOM 一致，不用查表。

---

接着看：[绑定与事件](03-bindings.md)。
