# 标准库 · 全局

OSL 的标准库不是"库"，是一堆全局对象。不用 import，直接 `fs.read(...)` 就行。

这一组按用途拆成四页，别在一页里找：

| 页 | 内容 |
| --- | --- |
| **本页** | 全局函数、容器与字符串的方法 |
| [文件与路径](06a-fs.md) | `fs`、`paths` |
| [系统与界面](06b-sys.md) | `sys`、`ui`、`win` |
| [时间与数据](06c-data.md) | `time`、`math`、`json`、`i18n`、`store`、`clip`、`console` |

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
    | `after(ms, fn)` | 一次性延迟（不随窗口关闭清理） |
    | `sleep(ms)` | **空实现**，主线程不能阻塞，留着兼容旧脚本 |
    | `notify(title, body[, icon])` | 系统通知 |
    | `open(path)` | 按路径打开，等同 `sys.openPath` |
    | `uuid()` | 随机 id |
    | `refresh()` | 请求重绘当前界面 |
    | `t(key, ...args)` `lang()` | 语言包，见 [多语言](../oml/05-i18n.md) |
    | `args` | 应用启动参数 |

!!! warning "sleep 不会睡"

    `sleep(1000)` 立即返回。要延后执行，用 `after(ms, fn)` 或 `every`。

## 容器与字符串的方法

=== "列表"

    `append` `push` `extend` `pop` `shift` `insert` `remove` `index` `count`
    `sort([fn])` `reverse` `clear` `join` `slice` `map` `filter` `find` `each`
    `sum` `first` `last` `contains` `clone` `keys`

    ```osl
    let nums = [3, 1, 2]
    print(nums.sort())          # 原地排序，返回 None
    print(nums.map(x => x * 2)) # [2, 4, 6]
    ```

=== "字典"

    `get(k[, default])` `set(k, v)` `has` `remove` `keys` `values` `items`
    `entries` `merge` `clear` `size` `clone` `each`

    ```osl
    let d = {"a": 1}
    print(d.get("b", 0))     # 0
    print(d.keys())          # ["a"]
    ```

=== "字符串"

    `upper` `lower` `strip` `lstrip` `rstrip` `split` `replace` `startswith`
    `endswith` `find` `contains` `count` `repeat` `capitalize` `title`
    `slice` `join` `format` `padStart` `padEnd`

    ```osl
    print("a,b,c".split(","))    # ["a", "b", "c"]
    print("x".repeat(3))         # xxx
    ```

!!! warning "键名和内置方法同名时，方法优先"

    字典里恰好有个键叫 `keys` 时，`d.keys()` 拿到的是方法。这种时候用下标 `d["keys"]`。
