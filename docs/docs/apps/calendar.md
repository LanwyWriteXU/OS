# 日历

`calendar` 是一个月视图，没有日程数据库 —— 它只负责把某个月摆出来，日期与本地化都交给
系统的 `time` 命名空间。

## 界面

- 顶部：上个月、下个月、今天。当前月份标题用 `time.intl()` 生成，跟随界面语言。
- 网格：周一到周日（起始日可设置），每格一个日期。
- 当月之外的日期用弱化颜色显示，点一下也能选中。
- 底部：选中日期与当月天数。

## 用到的系统能力

| 能力 | 调用 |
| --- | --- |
| 当前时间 | `time.now()` |
| 拆成字段 | `time.parts(ts)`，得到 `year month day weekday daysInMonth` |
| 造时间戳 | `time.make(year, month, day)`，月份从 1 开始 |
| 月名 / 星期名 | `time.intl(ts, "month")`、`time.intl(ts, "weekday")` |
| 每周起始日 | 设置项 `weekStart` |

自己写日历时最容易错的是"每月一号是周几"。这里用 `time.parts()` 直接拿 `weekday`，
不手算，也就不用处理闰年和跨年。

## 设置

| 设置 | 影响 |
| --- | --- |
| 每周起始日（`weekStart`） | 日历首列。改成周日，整张表跟着重排 |
| 界面语言（`lang`） | 月名与星期名的语言 |

!!! tip "想要能记事的日历"

    现在只有视图。要做的话，把事件存成 `~/Documents/calendar.json`，用
    `fs.readJson` / `fs.writeJson` 读写，再在格子里加一个 `<For each="eventsOf(day)">` 就够，
    不需要动系统其它部分。
