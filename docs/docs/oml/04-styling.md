# 布局与样式

OML 只管"怎么排"，好不好看交给 CSS。这样组件语义保持干净，视觉细节集中在
`src/styles/` 的几份样式表里。

## 布局属性

=== "尺寸与间距"

    | 属性 | 变成 | 说明 |
    | --- | --- | --- |
    | `gap` | `gap` | 子元素间距，纯数字补 `px` |
    | `pad` / `padding` | `padding` | 支持 `pad="8 12"` |
    | `px` / `py` | 左右 / 上下内边距 | |
    | `width` `height` `minw` `maxw` `minh` `maxh` | 对应尺寸 | 数字补 `px`，`100%` 原样 |

=== "对齐与弹性"

    | 属性 | 变成 | 说明 |
    | --- | --- | --- |
    | `flex` | `flex` | `flex="1"` 展开为 `1 1 0%` |
    | `align` | `align-items` | `start` `end` `center` `stretch` `baseline` |
    | `justify` | `justify-content` | `between` `around` `evenly` |
    | `wrap` | `flex-wrap` | `wrap="true"` |

=== "网格与杂项"

    | 属性 | 变成 |
    | --- | --- |
    | `cols` / `rows` | `grid-template-*`，数字展开成 `repeat(n, minmax(0, 1fr))` |
    | `radius` `bg` `overflow` `z` | 对应的 CSS |

    ```xml
    <HBox pad="10 14" gap="8" align="center">
      <Label text="标题" flex="1"/>
      <Button text="确定" variant="primary"/>
    </HBox>
    ```

## class 与 variant

```xml
<Button class="side-item {active ? 'active' : ''}" text="外观"/>
<Button variant="primary" text="保存"/>
<Button variant="danger" text="删除"/>
<Button variant="ghost" text="取消"/>
```

- `class` 追加到组件自带的类名之后，支持插值，适合做选中态。
- `variant` 只会加一个类名：`primary` / `danger` / `ghost`。

## style

```xml
<Div style="left:{menuX}px"/>
<Label style="width:auto;flex:1;text-align:left"/>
```

内联样式与元素初始样式合并；带插值时每次刷新重算。样式表里优先用 CSS 变量，
不要把颜色硬编码在 OML 里 —— 主题一换就露馅。

## 设计令牌

=== "变量表"

    `src/styles/base.css` 定义了一套变量，跟着 `body[data-theme]` 切换。

    | 变量 | 用途 |
    | --- | --- |
    | `--bg` `--surface` `--surface-2` `--surface-3` | 背景层级 |
    | `--text` `--muted` | 文字 |
    | `--border` `--border-strong` | 边框 |
    | `--hover` `--active` | 交互态 |
    | `--accent` `--accent-2` | 强调色（设置可改） |
    | `--radius` `--radius-sm` | 圆角 |
    | `--shadow` `--shadow-sm` | 阴影 |
    | `--font` `--mono` | 字体 |

=== "用法"

    ```css
    .my-badge {
      background: var(--accent-a18);
      color: var(--accent);
    }
    ```

=== "不要用 color-mix"

    !!! warning "这个构建的 Chromium 不支持 `color-mix()`"

        所以强调色都预先算成了 `--accent-a8` … `--accent-a72` 这批变量。写 `color-mix(...)`
        会让整条声明失效 —— 不是颜色不准，是完全没颜色。

## 用户样式表

=== "改这里"

    四份系统样式表（`base` / `shell` / `apps` / `terminal`）在构建期被内联，运行时改不动。
    想看它们，去 `/usr/src/styles/*.css`（只读快照）。

    要加自己的规则，改这一份：

    ```
    /usr/share/user.css
    ```

    它注入在所有系统样式**之后**，同优先级下后者胜 —— 覆盖不需要 `!important`，也不用动
    系统文件。**保存即生效**：内核监听 VFS，改完当场重绘，没有 reload 这一步。

=== "作用域"

    ```css
    /* 全局 */
    :root { --radius: 2px; --radius-sm: 2px; }
    body[data-theme="dark"] { --accent: #ff9f45; }

    /* 只改一个应用：窗口元素带 data-app */
    .win[data-app="calculator"] .cal-key { border-radius: 2px; }
    ```

    所有应用在同一个文档里，用 `.win[data-app="…"]` 就能作用域化，一份文件比 N 份更好找。

=== "写坏了"

    不会白屏：CSS 按规则失效，系统样式还在下面兜着，最坏是自定义部分不生效。
    删掉这个文件就回退（下次启动重建一份空模板）。

    !!! note "为什么不用 @layer"

        目标环境早于 `color-mix`，也可能早于层叠层。靠注入顺序决定优先级，效果一样，
        兼容性没有额外要求。

## 全局外观开关

`body` 上有两个属性由设置驱动，样式可以据此切换窗口装饰：

- `data-theme="dark|light"`
- `data-style="win|mac"`

```css
body[data-style="mac"] .win-btn { border-radius: 50%; }
```

壁纸用 `.wall-<名称>` 类实现，`<VBox class="shell wall-{wallpaper}">` 一行就切换了。

## 常用类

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

- 设置类的行用 `<HBox class="set-row">`，左信息区 `flex="1"`，右侧控件固定宽度。
- 工具条用 `<HBox class="editor-bar">` 这类专用类，高度和内边距已在 CSS 里统一。
- 按钮组直接放 `HBox` 里就有 6px 间距；要贴合的分段控件用 `.seg`。

---

接着看：[多语言](05-i18n.md)。
