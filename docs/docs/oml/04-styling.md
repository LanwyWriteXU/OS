# 布局与样式属性

OML 只管"怎么排"，视觉细节交给 CSS。这一页是 OML 里的布局属性、`class`、`variant`、`style`。
设计令牌与用户样式表在[样式与主题](04a-theme.md)。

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

## class

`class` 追加到组件自带的类名之后，支持插值，适合做选中态：

```xml
<Button class="side-item {active ? 'active' : ''}" text="外观"/>
<Label class="task-row {it.done ? 'done' : ''}"/>
```

组件的起始类名固定，例如 `Button` → `ui-btn`，`Input` → `ui-input`。改样式时按这套骨架写
选择器，比猜类名靠谱。完整骨架见[组件 · 布局与容器](02-widgets.md)。

## variant

只会加一个类名，没有更多语义：

```xml
<Button variant="primary" text="保存"/>
<Button variant="danger" text="删除"/>
<Button variant="ghost" text="取消"/>
```

## style

```xml
<Div style="left:{menuX}px"/>
<Label style="width:auto;flex:1;text-align:left"/>
```

内联样式与元素初始样式合并；带插值时每次刷新重算。

!!! warning "颜色别写死在 OML 里"

    `<Label style="color:#ff9f45"/>` 在切换主题之后会变成对比度灾难。
    颜色一律走 CSS 变量，见[设计令牌](04a-theme.md)。
