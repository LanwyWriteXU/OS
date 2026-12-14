# 组件 · 布局与容器

这页只有"把界面排开"的标签：排列、网格、滚动、分隔。
文本、按钮、输入这些控件在[控件](02a-controls.md)。

所有组件都支持通用属性：`class` `style` `if` `visible` `gap` `pad` `flex` `width`
`height`。下面只列各组件**额外**的关键属性。

## 排列

| 标签 | 说明 |
| --- | --- |
| `VBox` / `Column` | 纵向排列 |
| `HBox` / `Row` | 横向排列，默认 `gap: 6px` |
| `Center` | 居中容器 |
| `Spacer` | 弹性占位，把两侧元素推开 |

```xml
<HBox pad="12 16" gap="8" align="center">
  <Label text="标题" flex="1"/>
  <Button text="确定" variant="primary"/>
</HBox>
```

`HBox` 默认 6px 间距，是为了相邻按钮不贴在一起。要紧凑排列写 `gap="0"`。

## 网格与层叠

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

## 容器

| 标签 | 说明 |
| --- | --- |
| `Div` / `Box` | 无样式容器，可挂 `class` 和事件 |
| `Card` | 带背景、边框、圆角与内边距的卡片 |
| `Scroll` | 可滚动容器（`overflow: auto`） |
| `List` | 纵向列表容器 |

## 应用骨架

| 标签 | 说明 |
| --- | --- |
| `Window` | 应用根容器，撑满窗口主体，纵向排列 |
| `Toolbar` | 横向工具条，带下边框 |
| `StatusBar` | 底部状态条，带上边框 |

```xml
<Window title="演示" width="560" height="380" min-width="420">
  <Toolbar>
    <Label text="文件" flex="1"/>
    <IconButton icon="save" title="保存"/>
  </Toolbar>
  <Scroll flex="1" pad="12">
    <Label text="{content}"/>
  </Scroll>
  <StatusBar><Label text="{status}"/></StatusBar>
</Window>
```

尺寸写在 `<Window>` 根元素上，注册表不抄一份。

## 对话框

```xml
<Modal title="{title}" icon="{icon}">
  <Label text="{message}"/>
  <Input if="{isPrompt}" bind="value"/>
</Modal>
```

`Modal` 默认点遮罩会关闭，写 `dismiss="false"` 就不关 —— 需要用户必须选一个时用。
