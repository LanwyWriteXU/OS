# 布局与样式

OML 只管"怎么排"，好不好看交给 CSS。这样组件语义保持干净，视觉细节集中在
`src/styles/` 的几份样式表里。

## 布局属性

这些属性都是内联样式的快捷写法，写 OML 时比记 CSS 属性名省事。

| 属性 | 变成 | 说明 |
| --- | --- | --- |
| `gap` | `gap` | 子元素间距，纯数字自动补 `px` |
| `pad` / `padding` | `padding` | 支持 `pad="8 12"` |
| `px` / `py` | 左右 / 上下内边距 | |
| `flex` | `flex` | `flex="1"` 展开为 `1 1 0%` |
| `align` | `align-items` | 可以写 `start` `end` `center` `stretch` `baseline` |
| `justify` | `justify-content` | 可以写 `between` `around` `evenly` |
| `wrap` | `flex-wrap` | `wrap="true"` |
| `cols` / `rows` | `grid-template-*` | 数字展开成 `repeat(n, minmax(0, 1fr))` |
| `width` `height` `minw` `maxw` `minh` `maxh` | 对应尺寸 | 数字补 `px`，`100%` 原样 |
| `radius` `bg` `overflow` `z` | 对应的 CSS | |

```xml
<HBox pad="10 14" gap="8" align="center">
  <Label text="标题" flex="1"/>
  <Button text="确定" variant="primary"/>
</HBox>
```

这段就是"一行工具条：左边标题撑满，右边一个主按钮"。

## class 与 variant

```xml
<Button class="side-item {active ? 'active' : ''}" text="外观"/>
<Button variant="primary" text="保存"/>
<Button variant="danger" text="删除"/>
<Button variant="ghost" text="取消"/>
```

- `class` 追加到组件自带的类名后面，支持插值，适合做选中态。
- `variant` 只会加一个类名：`primary` / `danger` / `ghost`，别指望它做更多。

## style

```xml
<Div style="left:{menuX}px"/>
<Label style="width:auto;flex:1;text-align:left"/>
```

内联样式会跟元素初始样式合并；带插值时每次刷新重算。样式表里优先用 CSS 变量，
不要把颜色硬编码在 OML 里 —— 主题一换就露馅。

## 设计令牌

`src/styles/base.css` 里定义了一套变量，跟着 `body[data-theme]` 切换。写样式时用它们，
不要写死颜色。

| 变量 | 用途 |
| --- | --- |
| `--bg` `--surface` `--surface-2` `--surface-3` | 背景层级 |
| `--text` `--muted` | 文字 |
| `--border` `--border-strong` | 边框 |
| `--hover` `--active` | 交互态 |
| `--accent` `--accent-2` | 强调色（设置面板可改） |
| `--radius` `--radius-sm` | 圆角 |
| `--shadow` `--shadow-sm` | 阴影 |
| `--font` `--mono` | 字体 |

```css
.my-badge {
  background: var(--accent-a18);
  color: var(--accent);
}
```

!!! warning "这个构建的 Chromium 不支持 color-mix()"

    所以所有强调色都预先算成了 `--accent-a8` … `--accent-a72` 这一批变量。写
    `color-mix(...)` 会让整条声明失效，不是"颜色不准"，是"完全没颜色"。

## 改样式：只有一个入口

四份系统样式表（`base` / `shell` / `apps` / `terminal`）在构建期被内联进 bundle，
运行时改不动。想看它们，去 `/usr/src/styles/*.css`（只读快照）。

要加自己的规则，改这一份：

```
/usr/share/user.css
```

它被注入到所有系统样式**之后**，同优先级下后者胜 —— 覆盖不需要 `!important`，也不用
动系统文件。**保存即生效**：内核在监听 VFS，改完当场重绘，没有 reload 这一步。
在 IDE、便签、文件管理器里改都一样。

```css
/* /usr/share/user.css */
:root { --radius: 2px; --radius-sm: 2px; }
body[data-theme="dark"] { --accent: #ff9f45; }

/* 只改一个应用：窗口元素带 data-app */
.win[data-app="calculator"] .cal-key { border-radius: 2px; }
```

写坏了不会白屏：CSS 按规则失效，系统那几份还在下面兜着，最坏是自定义的部分不生效。
删掉这个文件就是回退（下次启动会重建一份空模板）。

!!! note "为什么不用 @layer"

    目标环境早于 `color-mix`，也可能早于层叠层。所以靠注入顺序决定优先级，效果一样，
    兼容性没有额外要求。

    另外，没有给每个应用单开一份 CSS —— 所有应用在同一个文档里，用
    `.win[data-app="…"]` 就能作用域化，一份文件比 N 份更好找。

## 全局外观开关

`body` 上有两个属性由设置驱动，样式可以据此切换窗口装饰：

- `data-theme="dark|light"`
- `data-style="win|mac"`

```css
body[data-style="mac"] .win-btn { border-radius: 50%; }
```

壁纸用 `.wall-<名称>` 类实现，`<VBox class="shell wall-{wallpaper}">` 一行就切换了。

## 常用类

写界面时反复会用到这几个，比自己造轮子快：

| 类 | 用途 |
| --- | --- |
| `ui-card` | 卡片容器 |
| `side-item` | 侧栏条目，选中态加 `active` |
| `seg` | 分段控件容器，内部按钮加 `on` 表示选中 |
| `set-row` / `set-info` / `set-name` / `set-desc` | 设置项排版 |
| `empty` | 空状态 |
| `ui-muted` | 弱化文字 |
| `tile` / `row` | 文件管理器的网格项与列表行 |

## 排版约定

几条不用商量的约定，照着写界面就不会歪：

- 设置类的行用 `<HBox class="set-row">`，左信息区 `flex="1"`，右侧控件固定宽度。
- 工具条用 `<HBox class="editor-bar">` 这类专用类，高度和内边距已经在 CSS 里统一。
- 按钮组直接放 `HBox` 里就有 6px 间距；要贴合的分段控件用 `.seg`。

---

接着看：[多语言](05-i18n.md)。
