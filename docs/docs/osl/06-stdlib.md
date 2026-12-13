# 标准库

OSL 的标准库不是"库"，是一堆全局对象。不用 import，直接写 `fs.read(...)` 就行。
这页是查表用的：先看分类，再进对应小节。

| 想做什么 | 用哪个 |
| --- | --- |
| 读写文件、目录操作 | [`fs`](#fs-文件系统) [`paths`](#paths-路径工具) |
| 开窗口、读写设置、系统信息 | [`sys`](#sys-系统调用) [`win`](#win-当前窗口) |
| 弹框、通知、右键菜单 | [`ui`](#ui-界面交互) |
| 时间与日期 | [`time`](#time-时间) |
| 数学、JSON、语言包 | [`math`](#math) [`json`](#json) [`i18n`](#i18n) |
| 本地存储、剪贴板、控制台 | [`store` `clip` `console`](#store-clip-console) |

## 全局函数

| 函数 | 说明 |
| --- | --- |
| `print(...)` | 输出；在应用里会写进输出面板，同时进开发者控制台 |
| `len(v)` | 字符串 / 列表 / 字典 / 宿主对象的长度 |
| `range(a[, b[, step]])` | 数字序列，返回列表 |
| `str` `int` `float` `bool` | 类型转换 |
| `type(v)` | 类型名，例如 `"int"` `"dict"` `"function"` |
| `sum` `min` `max` `abs` `round` | 数值工具（`min` / `max` 可以收多个参数，也可以收一个列表） |
| `sorted(list[, key])` `reversed(list)` | 返回新列表，不动原列表 |
| `enumerate(list)` | `[[0, v0], [1, v1], …]` |
| `zip(a, b, …)` | 按最短的长度配对 |
| `map(fn, list)` `filter(fn, list)` | 函数式工具 |
| `any(list)` `all(list)` | 真值判断 |
| `chr(n)` `ord(s)` | 字符与码点 |
| `eval(src)` | 在**全局作用域**求值一段表达式字符串 |
| `every(ms, fn)` | 定时执行，窗口关闭时自动清理 |
| `after(ms, fn)` | 一次性延迟执行（不随窗口关闭清理） |
| `notify(title, body[, icon])` | 系统通知 |
| `open(path)` | 按路径打开，等同 `sys.openPath` |
| `uuid()` | 随机 id |
| `refresh()` | 请求重绘当前界面 |
| `t(key, ...args)` | 语言包查找，见 [多语言](../oml/05-i18n.md) |
| `lang()` | 当前界面语言，`"en"` 或 `"zh"` |
| `sleep(ms)` | **空实现**，主线程不能阻塞，留着只为兼容旧脚本[^sleep] |
| `args` | 应用启动参数，`args.get("path")` 拿文件路径 |

[^sleep]: 真要让出主线程，用 `after(ms, fn)` 或者 `every`。`sleep` 在自举出来的解释器里
    也是一样空转，别指望它。

错误构造器 `Error` `TypeError` `ValueError` `RangeError` 也在这层，配合 `raise` 用。

## fs — 文件系统

| 方法 | 说明 |
| --- | --- |
| `read(path)` `write(path, text)` `append(path, text)` | 文本读写 |
| `list(path)` | 目录项，每项含 `name path type size mtime ctime ext mode` |
| `mkdir` `remove` `rename(from, to)` `copy(from, to)` | 结构操作 |
| `exists` `isDir` `stat` | 查询 |
| `size(path)` `count(path)` `sizeText(bytes)` | 容量统计与人类可读的体积 |
| `cwd()` `home()` `normalize(path)` | 路径环境 |
| `readJson` `writeJson` | 与字典互转 |
| `search(root, query[, limit])` | 递归按文件名搜索 |
| `touch(path)` | 建空文件，或刷新修改时间 |

`write` 会自动创建父目录，`remove` 是递归删。所有操作都是同步的 —— 读到了就是读到了。

!!! tip "存结构化数据用 readJson / writeJson"

    自己拼字符串存配置，早晚遇到转义和换行的问题。`fs.writeJson(path, dict)` 一步到位，
    `fs.readJson(path)` 拿回来就是字典，键顺序也保留。

## paths — 路径工具

`join` `dirname` `basename` `extname` `normalize` `split` `home` `relative`

`relative("/home/user/a")` 返回 `"~/a"`，适合往界面上显示短路径。

## sys — 系统调用

比 fs 大一截，按用途分四组看。

**应用与窗口**

| 方法 | 说明 |
| --- | --- |
| `open(appId[, args])` | 启动应用，`args` 是字典 |
| `openPath(path)` | 按路径打开：目录进文件管理器，`.desktop` 启动应用 |
| `apps()` | 已安装应用列表（`id name icon`，名称已本地化） |
| `windows()` | 窗口列表（`id appId title icon minimized active maximized`） |
| `focusWindow` `minimizeWindow` `closeWindow` `minimizeAll` | 窗口控制 |

**通知与设置**

| 方法 | 说明 |
| --- | --- |
| `notify(title, body[, icon])` | 发通知 |
| `notifications()` `dismissNotification(id)` | 通知管理 |
| `settings()` `setSetting(key, value)` | 读写系统设置 |

**系统信息**

| 方法 | 说明 |
| --- | --- |
| `version()` `uptime()` `info()` `user()` `hostname()` | 版本与身份 |
| `platform()` `arch()` | 平台描述 |
| `battery()` | `{ supported, level, charging, chargingTime, dischargingTime }` |
| `network()` | 是否在线（`navigator.onLine`） |
| `volume()` `setVolume(n)` `toggleMute()` | 系统音量 0–100 |
| `viewport()` | 工作区尺寸 `{ width, height }` |
| `metrics()` | 快照：`windows apps files bytes logs uptime` |

**运行与日志**

| 方法 | 说明 |
| --- | --- |
| `runScript(source[, path])` | 在隔离解释器里跑 OSL，返回 `{ ok, output, error }` |
| `log(level, message)` | 写系统日志，level 取 `info` `app` `notice` `error` `system` |
| `logs([limit])` | 读日志，返回 `{ id, time, level, message }` |
| `clearLogs()` | 清空环形缓冲 |
| `reloadApps()` | 重读 `/etc/apps.json` 并刷新界面 |
| `frontEnd()` `setFrontEnd(kind)` | 解析后端：`"ts"` 或 `"osl"`，只影响之后新建的解释器 |
| `backend()` `setBackend(kind)` | 执行后端：`"interp"` 解释，`"compile"` 编译成 JS |
| `recent()` `touchRecent(path)` | 最近文件 |
| `lock()` `power(mode)` `factoryReset()` | 电源与重置 |

!!! note "两个开关都是「以后生效」"

    两个开关只影响**之后新建**的解释器。已经开着的窗口还是老后端，要换得关掉重开。
    这么设计是为了避免运行中的脚本在半路换了执行方式。

## ui — 界面交互

| 方法 | 说明 |
| --- | --- |
| `refresh()` | 同全局 `refresh()` |
| `alert(message[, title])` | 提示框 |
| `confirm(message, onOk[, title])` | 确认框 |
| `prompt(title, value, onOk)` | 输入框 |
| `toast(message[, icon])` | 右下角气泡 |
| `menu(items, onPick[, x, y])` | 右键菜单 |
| `chooseImage(onPick)` | 原生图片选择器，回调收到 data URL |

`menu` 的 `items` 是字典列表，字段为 `label icon id sep danger kbd`。回调收到的是
**同一个字典**，用 `it.get("id")` 判断点了哪一条：

```osl
ui.menu([{"label": "复制", "id": "copy"}, {"sep": True}, {"label": "删除", "id": "del", "danger": True}], fn(it):
    if it.get("id") == "del":
        removeFile()
)
```

## win — 当前窗口

`setTitle` `close` `minimize` `maximize` `restore` `toggleMax` `setSize(w, h)`
`move(x, y)` `center` `toggleFullscreen` `isFullscreen` `isMaximized` `id`

这些方法只作用于**当前窗口** —— 也就是运行这段脚本的那个窗口。要操作别人的窗口，
用 `sys.focusWindow(id)` 这类。

## time — 时间

| 方法 | 说明 |
| --- | --- |
| `now()` | 毫秒时间戳 |
| `format(ts, fmt)` | 自定义格式化 |
| `parts(ts)` | `{ year month day weekday hours minutes seconds daysInMonth timestamp }` |
| `make(year, month, day[, h, m])` | 由日历字段造时间戳，月份从 1 开始 |
| `intl(ts, style)` | 按当前语言格式化 |
| `startOfDay(ts)` `addDays(ts, n)` | 日期运算 |
| `date()` `year()` | 快速取值 |

格式化占位符：`YYYY YY MMMM MMM MM DD dd d dddd ddd HH hh mm ss A`。

`intl` 的 style 可选 `month` `monthYear` `weekday` `weekdayShort` `date` `time` `full`。
中文界面下 `month` 得到"十二月"，英文界面下得到 "December" —— 要跟随语言就用它，
别自己拼。[^time]

[^time]: `format` 是固定输出，不跟随语言。日历和时钟应用里都能看到两种用法的分工：
    数字用 `format`，月名和星期用 `intl`。

## math

`pi` `e` `floor` `ceil` `round(n[, digits])` `abs` `sqrt` `pow` `min` `max`
`random()` `randint(a, b)` `sign`

## json

`parse(text)` 得到字典或列表，`stringify(value[, pretty])` 得到文本。
`JSON` 是同一个命名空间的别名，两种写法都行。

```osl
let cfg = json.parse(fs.read("/usr/share/i18n/zh.json"))
print(cfg.get("Files"))
fs.write("/tmp/copy.json", JSON.stringify(cfg, True))
```

## i18n

| 方法 | 说明 |
| --- | --- |
| `catalog([lang])` | 读语言包并解析成字典，默认当前语言 |
| `reload()` | 重读 `/usr/share/i18n/*.json` 并重绘所有窗口 |
| `langs()` | 支持的语言码列表 |

## store clip console

- `store.get(key[, default])` `store.set(key, value)` `store.remove(key)`：localStorage。
- `clip.read()` `clip.write(text)`：剪贴板。
- `console.log/warn/error(...)`：写进终端输出。

## 容器上的方法

**列表**：`append` `push` `extend` `pop` `shift` `insert` `remove` `index`
`count` `sort([fn])` `reverse` `clear` `join` `slice` `map` `filter` `find`
`each` `sum` `first` `last` `contains` `clone` `keys`

**字典**：`get(k[, default])` `set(k, v)` `has` `remove` `keys` `values`
`items` `entries` `merge` `clear` `size` `clone` `each`

**字符串**：`upper` `lower` `strip` `lstrip` `rstrip` `split`
`replace` `startswith` `endswith` `find` `contains` `count` `repeat`
`capitalize` `title` `slice` `join` `format` `padStart` `padEnd`

```osl
print("a,b,c".split(","))    # ["a", "b", "c"]
print([3, 1, 2].sort())      # 原地排序，返回 None
print({"a": 1}.keys())       # ["a"]
```

!!! warning "键名和内置方法同名时，方法优先"

    字典里恰好有一个叫 `keys` 的键时，`d.keys()` 拿到的是方法，不是那个值。
    这种时候用下标取值：`d["keys"]`。

---

到这里 OSL 的用法就讲完了。接下来是界面：[OML 概览](../oml/01-overview.md)。
