# 时钟

`clock` 有三样东西：一个纯 CSS 画的表盘、一行数字时间、一个秒表。121 行，没有依赖。

## 表盘

12 个刻度与三根指针都是 `Div` 加 `style` 旋转：

```xml
<Div class="clock-hand hour" style="transform:rotate({hourDeg}deg)"/>
```

角度在 `onRefresh()` 里由 `time.parts()` 算出来，指针宽度固定，长度按小时/分钟/秒各自设定。
没有位图，没有 SVG 动画，改颜色就改 CSS 变量。

## 数字时间与日期

- 时间跟随设置项 `clock24` 决定 24 小时制还是 12 小时制。
- 日期用 `time.intl(ts, "weekdayShort")` + `time.intl(ts, "date")`，跟随界面语言。
- 刷新节奏是 `every(200, tick)`，每秒五次 —— 肉眼够顺，也不浪费。

## 秒表

| 操作 | 行为 |
| --- | --- |
| 开始 | 记下 `time.now()`，`swRunning = true` |
| 停止 | 把这一段的耗时加进 `swElapsed` |
| 清零 | `swElapsed = 0` |

显示值是 `now - swStart + swElapsed`，每次刷新重算。**不累加定时器的间隔** —— 用累加写法时，
浏览器在后台标签页里降频，秒表就会越走越慢。

## 为什么用 200 毫秒

`every` 走的是 `setInterval`，刷新越频繁，界面重算越多次。200 毫秒对指针够用；
真正的秒表精度由时间戳差值保证，跟刷新频率无关。

!!! note "换一个刷新策略"

    想要更省资源，可以把刷新压到 1000 毫秒，只在秒表运行时临时提到 100 毫秒 ——
    `every` 返回的句柄可以在脚本里决定什么时候停。窗口关闭时定时器会自动清理。
