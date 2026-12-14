# 标准库

OSL 的标准库不是"库"，是一堆全局对象。不用 import，直接 `fs.read(...)` 就行。
这页按命名空间分块，查的时候点标签。

| 想做什么 | 去哪块 |
| --- | --- |
| 读写文件、目录操作 | `fs` / `paths` |
| 开窗口、设置、系统信息 | `sys` / `win` |
| 弹框、通知、右键菜单 | `ui` |
| 时间与日期 | `time` |
| 数学、JSON、语言包 | `math` / `json` / `i18n` |
| 存储、剪贴板、控制台 | `store` / `clip` / `console` |

## 全局函数

=== "常用"

    | 函数 | 说明 |
    | --- | --- |
    | `print(...)` | 输出；应用里进输出面板，同时进开发者控制台 |
    | `len(v)` | 字符串 / 列表 / 字典 / 宿主对象的长度 |
    | `range(a[, b[, step]])` | 数字序列 |
    | `str` `int` `float` `bool` | 类型转换 |
    | `type(v)` | 类型名 |
    | `sum` `min` `max` `abs` `round` | 数值工具 |
    | `sorted(list[, key])` `reversed(list)` | 返回新列表 |

=== "函数式与迭代"

    | 函数 | 说明 |
    | --- | --- |
    | `enumerate(list)` | `[[0, v0], [1, v1], …]` |
    | `zip(a, b, …)` | 按最短长度配对 |
    | `map(fn, list)` `filter(fn, list)` | 函数式工具 |
    | `any(list)` `all(list)` | 真值判断 |
    | `chr(n)` `ord(s)` | 字符与码点 |
    | `eval(src)` | 在全局作用域求值一段表达式 |

=== "定时与系统"

    | 函数 | 说明 |
    | --- | --- |
    | `every(ms, fn)` | 定时执行，窗口关闭自动清理 |
    | `after(ms, fn)` | 一次性延迟（不随手关窗口清理） |
    | `sleep(ms)` | **空实现**，主线程不能阻塞，留着兼容旧脚本 |
    | `notify(title, body[, icon])` | 系统通知 |
    | `open(path)` | 按路径打开，等同 `sys.openPath` |
    | `uuid()` | 随机 id |
    | `refresh()` | 请求重绘当前界面 |
    | `t(key, ...args)` `lang()` | 语言包，见 [多语言](../oml/05-i18n.md) |
    | `args` | 应用启动参数 |

## fs 与 paths

=== "读写"

    | 方法 | 说明 |
    | --- | --- |
    | `read(path)` `write(path, text)` `append(path, text)` | 文本读写 |
    | `readJson` `writeJson` | 与字典互转 |
    | `touch(path)` | 建空文件，或刷新修改时间 |

    `write` 自动创建父目录。存结构化数据请用 `readJson` / `writeJson`，
    自己拼字符串早晚遇到转义和换行问题。

=== "目录与查询"

    | 方法 | 说明 |
    | --- | --- |
    | `list(path)` | 目录项：`name path type size mtime ctime ext mode` |
    | `mkdir` `remove` `rename(from, to)` `copy(from, to)` | 结构操作 |
    | `exists` `isDir` `stat` | 查询 |
    | `search(root, query[, limit])` | 递归按文件名搜索 |
    | `size(path)` `count(path)` `sizeText(bytes)` | 容量统计 |

    `remove` 是递归删，没有回收站。

=== "路径工具"

    `paths.join` `dirname` `basename` `extname` `normalize` `split` `home` `relative`

    `paths.relative("/home/user/a")` 返回 `"~/a"`，适合往界面上显示短路径。
    `paths.cwd()` / `paths.home()` / `paths.normalize()` 也在 `fs` 上各有一份。

## sys

=== "应用与窗口"

    | 方法 | 说明 |
    | --- | --- |
    | `open(appId[, args])` | 启动应用 |
    | `openPath(path)` | 目录进文件管理器，`.desktop` 启动应用 |
    | `apps()` | 已装应用列表 |
    | `windows()` | 窗口列表（含 minimized / active / maximized） |
    | `focusWindow` `minimizeWindow` `closeWindow` `minimizeAll` | 窗口控制 |

=== "设置与通知"

    | 方法 | 说明 |
    | --- | --- |
    | `settings()` `setSetting(key, value)` | 读写系统设置 |
    | `notify(title, body[, icon])` | 发通知 |
    | `notifications()` `dismissNotification(id)` | 通知管理 |

=== "系统信息"

    | 方法 | 说明 |
    | --- | --- |
    | `version` `uptime` `info` `user` `hostname` | 版本与身份 |
    | `platform` `arch` | 平台描述 |
    | `battery()` | 电量与充电状态 |
    | `network()` | 是否在线 |
    | `volume()` `setVolume(n)` `toggleMute()` | 音量 0–100 |
    | `viewport()` | 工作区尺寸 |
    | `metrics()` | 窗口 / 应用 / 文件 / 字节 / 日志 / 运行时长快照 |

=== "运行与日志"

    | 方法 | 说明 |
    | --- | --- |
    | `runScript(source[, path])` | 隔离解释器跑 OSL，返回 `{ ok, output, error }` |
    | `log(level, message)` | 写系统日志 |
    | `logs([limit])` `clearLogs()` | 读 / 清空日志 |
    | `reloadApps()` | 重读 `/etc/apps.json` |
    | `recent()` `touchRecent(path)` | 最近文件 |
    | `lock()` `power(mode)` `factoryReset()` | 电源与重置 |

=== "切换后端"

    | 方法 | 说明 |
    | --- | --- |
    | `frontEnd()` `setFrontEnd("ts" \| "osl")` | 解析器 |
    | `backend()` `setBackend("interp" \| "compile")` | 执行方式 |

    !!! note "只影响之后新建的解释器"

        两个开关都对已开着的窗口无效，要换得关掉重开。这样运行中的脚本不会半路换执行方式。

## ui 与 win

=== "对话框"

    | 方法 | 说明 |
    | --- | --- |
    | `alert(message[, title])` | 提示框 |
    | `confirm(message, onOk[, title])` | 确认框 |
    | `prompt(title, value, onOk)` | 输入框 |
    | `toast(message[, icon])` | 右下角气泡 |
    | `chooseImage(onPick)` | 原生图片选择器，回调收到 data URL |

=== "菜单"

    ```osl
    ui.menu([{"label": "复制", "id": "copy"}, {"sep": True}, {"label": "删除", "id": "del", "danger": True}], fn(it):
        if it.get("id") == "del":
            removeFile()
    )
    ```

    `items` 是字典列表，字段 `label` `icon` `id` `sep` `danger` `kbd`。回调收到的是**同一个
    字典**，用 `it.get("id")` 判断。

=== "窗口"

    `win.setTitle` `close` `minimize` `maximize` `restore` `toggleMax` `setSize(w, h)`
    `move(x, y)` `center` `toggleFullscreen` `isFullscreen` `isMaximized` `id`

    这些只作用于运行脚本的那个窗口。

## time · math · json · i18n

=== "time"

    | 方法 | 说明 |
    | --- | --- |
    | `now()` | 毫秒时间戳 |
    | `format(ts, fmt)` | 自定义格式化 |
    | `parts(ts)` | `year month day weekday hours minutes seconds daysInMonth` |
    | `make(year, month, day[, h, m])` | 造时间戳，月份从 1 开始 |
    | `intl(ts, style)` | 按当前语言格式化 |
    | `startOfDay` `addDays` `date` `year` | 日期运算与快捷取值 |

    格式占位符：`YYYY YY MMMM MMM MM DD dd d dddd ddd HH hh mm ss A`。
    `intl` 的 style：`month` `monthYear` `weekday` `weekdayShort` `date` `time` `full`。

=== "math"

    `pi` `e` `floor` `ceil` `round(n[, digits])` `abs` `sqrt` `pow` `min` `max`
    `random()` `randint(a, b)` `sign`

=== "json"

    `parse(text)` → 字典或列表；`stringify(value[, pretty])` → 文本。`JSON` 是别名。

    ```osl
    let cfg = json.parse(fs.read("/usr/share/i18n/zh.json"))
    fs.write("/tmp/copy.json", JSON.stringify(cfg, True))
    ```

=== "i18n"

    `catalog([lang])` 读语言包并解析；`reload()` 重读并重绘；`langs()` 列出支持的语言码。

## store · clip · console

- `store.get(key[, default])` `store.set(key, value)` `store.remove(key)`：localStorage。
- `clip.read()` `clip.write(text)`：剪贴板。
- `console.log/warn/error(...)`：写进终端输出。

## 容器上的方法

=== "列表"

    `append` `push` `extend` `pop` `shift` `insert` `remove` `index` `count`
    `sort([fn])` `reverse` `clear` `join` `slice` `map` `filter` `find` `each`
    `sum` `first` `last` `contains` `clone` `keys`

=== "字典"

    `get(k[, default])` `set(k, v)` `has` `remove` `keys` `values` `items`
    `entries` `merge` `clear` `size` `clone` `each`

=== "字符串"

    `upper` `lower` `strip` `lstrip` `rstrip` `split` `replace` `startswith`
    `endswith` `find` `contains` `count` `repeat` `capitalize` `title`
    `slice` `join` `format` `padStart` `padEnd`

```osl
print("a,b,c".split(","))    # ["a", "b", "c"]
print([3, 1, 2].sort())      # 原地排序，返回 None
```

!!! warning "键名和内置方法同名时，方法优先"

    字典里恰好有个键叫 `keys` 时，`d.keys()` 拿到的是方法。这种时候用下标 `d["keys"]`。

---

语言部分到此结束。接下来是界面：[OML 概览](../oml/01-overview.md)。
