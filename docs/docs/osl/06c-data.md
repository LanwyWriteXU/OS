# 时间与数据

时间、数学、JSON、语言包，以及 `store` / `clip` / `console` 这几个小命名空间。

## time

=== "取时间"

    | 方法 | 说明 |
    | --- | --- |
    | `now()` | 毫秒时间戳 |
    | `date()` `year()` | 快速取值 |
    | `parts(ts)` | 拆字段 |

    `parts()` 返回：
    `{ year, month, day, weekday, hours, minutes, seconds, daysInMonth, timestamp }`。
    `month` 从 1 开始，`weekday` 从 0（周日）开始。

=== "造时间"

    ```osl
    let ts = time.make(2026, 12, 15)        # 年 月 日
    let ts2 = time.make(2026, 12, 15, 9, 30) # 再带小时分钟
    ```

    月份从 1 开始。`startOfDay(ts)` / `addDays(ts, n)` 做日期运算。

=== "格式化"

    | 方法 | 说明 |
    | --- | --- |
    | `format(ts, fmt)` | 固定输出，不跟随语言 |
    | `intl(ts, style)` | 跟随界面语言 |

    占位符：`YYYY YY MMMM MMM MM DD dd d dddd ddd HH hh mm ss A`。

    `intl` 的 style：`month` `monthYear` `weekday` `weekdayShort` `date` `time` `full`。
    中文界面下 `month` 得到「十二月」，英文得到 "December"。

## math

`pi` `e` `floor` `ceil` `round(n[, digits])` `abs` `sqrt` `pow` `min` `max`
`random()` `randint(a, b)` `sign`

```osl
print(math.round(3.14159, 2))   # 3.14
print(math.randint(1, 6))       # 1–6
```

数学函数只接受数字或能解析成数字的字符串。

## json

`parse(text)` 得到字典或列表；`stringify(value[, pretty])` 得到文本。`JSON` 是别名。

```osl
let cfg = json.parse(fs.read("/usr/share/i18n/zh.json"))
fs.write("/tmp/pretty.json", JSON.stringify(cfg, True))
```

`stringify` 保留 `Map` 的插入顺序。

## i18n

| 方法 | 说明 |
| --- | --- |
| `catalog([lang])` | 读语言包并解析成字典 |
| `reload()` | 重读 `/usr/share/i18n/*.json` 并重绘所有窗口 |
| `langs()` | 支持的语言码列表 |

```osl
print(i18n.catalog().get("Files"))   # 文件
fs.write("/tmp/keys.txt", i18n.catalog("en").keys().join("\n"))
```

改语言包的完整流程见 [多语言](../oml/05-i18n.md)。

## store · clip · console

=== "store"

    `store.get(key[, default])` `store.set(key, value)` `store.remove(key)`

    就是 `localStorage`。键会加前缀，不会和系统设置撞。

=== "clip"

    `clip.read()` `clip.write(text)`

=== "console"

    `console.log(...)` `console.warn(...)` `console.error(...)`

    写进终端输出窗口，同时进浏览器控制台。

## 一个组合例子

```osl
let dir = "/home/user/Documents/Notes"
let files = fs.list(dir)
let today = time.startOfDay(time.now())

let recent = files.filter(fn(f):
    return f.get("mtime") and f.get("mtime") >= today
)

console.log("今天改过", len(recent), "个文件")
clip.write(recent.map(f => f.get("name")).join("\n"))
```

`fs.list` 给数据，`time` 给边界，`clip` 交给用户 —— 三个命名空间就能拼出一个够用的小工具。
