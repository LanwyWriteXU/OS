# 语法

这页是 OSL 的语法全表：块怎么写、字面量有几种、运算符谁先算、循环怎么写。
读完能看懂系统里任何一份 `.osl`。

## 块与缩进

=== "缩进规则"

    冒号是"一个块开始了"，下一行必须缩进。

    ```osl
    let a = 1
    if a > 0:
        print("positive")
    else:
        print("non-positive")
    ```

    缩进多少不重要，同一块里必须一致。四空格和 Tab 都能用，混着来报
    `Inconsistent indentation`。

=== "单行写法"

    很短的块可以写在一行：

    ```osl
    if a > 0: print("yes")
    ```

=== "折行"

    括号内的换行不产生语句边界，长表达式和长列表可以自由折行：

    ```osl
    let items = [
        "a",
        "b",
    ]
    ```

## 字面量

=== "数字"

    ```osl
    let n = 42
    let f = 3.14
    let big = 1_000_000     # 下划线只是给人看的
    let exp = 1.5e3         # 1500
    ```

    没有整数类型，`42` 和 `42.0` 是同一个值。`type()` 按有没有小数位分别报 `int` / `float`，
    只是为了显示好看。

=== "字符串"

    ```osl
    let s1 = "double"
    let s2 = 'single'       # 两种引号等价
    let multi = """第一行
    第二行"""                # 三引号保留换行

    print("literal {braces}")   # 没写 f 就不插值
    ```

=== "插值"

    `f"..."` 里的花括号会被求值，可以写任意表达式：

    ```osl
    let name = "origin"
    print(f"hello {name}, {1 + 2}")    # hello origin, 3
    print(f"共 {len(items)} 项")
    print(f"escaped {{brace}}")        # escaped {brace}
    ```

=== "列表与字典"

    ```osl
    let mixed = ["a", 1, True, None]
    let dict = {"name": "origin", "version": 1.1, 42: "answer"}
    ```

    字典保留插入顺序，键可以是任意值。空字典写 `{}`。

## 运算符

=== "优先级"

    | 级别 | 运算符 |
    | --- | --- |
    | 1（最高） | `()` `[]` `.` 调用 |
    | 2 | `**`（右结合） |
    | 3 | 一元 `-` `+` `not` `!` |
    | 4 | `*` `/` `//` `%` |
    | 5 | `+` `-` |
    | 6 | `<` `<=` `>` `>=` `in` `not in` `is` `is not` |
    | 7 | `and` `&&` |
    | 8 | `or` `\|\|` |
    | 9（最低） | 三元 `a if cond else b`、`cond ? a : b` |

=== "赋值"

    `=` `+=` `-=` `*=` `/=` `%=` `**=`

    赋值目标只求值一次，所以 `nextObj().count += 1` 里的 `nextObj()` 只调用一次。

=== "短路"

    `and` / `or` 短路求值，返回**操作数本身**：

    ```osl
    let label = name or "anonymous"
    ```

    `1 and 2` 是 `2`，`None or "x"` 是 `"x"`。要布尔值请套 `bool(...)`。

## 控制流

=== "if / elif / else"

    ```osl
    if score >= 90:
        grade = "A"
    elif score >= 80:
        grade = "B"
    else:
        grade = "C"
    ```

    没有 `switch`，多分支就用 `elif`。

=== "while"

    ```osl
    while n < 10:
        n += 1
    ```

=== "for"

    ```osl
    for i in range(3):
        print(i)

    for key, value in {"a": 1, "b": 2}:
        print(key + "=" + str(value))

    for index, item in enumerate(items):
        print(str(index) + ": " + item)
    ```

    单变量拿值，双变量拆 `[键, 值]` 或 `[下标, 值]`。

=== "break 与 continue"

    ```osl
    for i in range(10):
        if i == 3:
            continue
        if i == 6:
            break
    ```

## 循环的三个坑

=== "遍历的是副本"

    `for` 开始时会复制一份可迭代对象，循环体里改原列表不影响本次遍历。

    ```osl
    let xs = [1, 2, 3]
    for x in xs:
        xs.append(x)      # 不会无限循环
    ```

=== "循环变量活到循环之后"

    ```osl
    for i in range(3):
        pass
    print(i)      # 2
    ```

=== "闭包晚绑定"

    ```osl
    let fs = []
    for i in range(3):
        fs.append(fn(): return i)
    print(fs[0]())    # 3，不是 0
    ```

    三个函数共用同一个 `i`。想固定值就先 `let v = i` 再捕获。

## 索引与切片

```osl
let xs = [10, 20, 30, 40]
print(xs[0])         # 10
print(xs[-1])        # 40
print(xs[1:3])       # [20, 30]
print("origin"[1:4]) # rig
```

越界不报错：列表返回 `None`，字符串返回 `""`。往不存在的下标赋值也被忽略（列表不自动扩容）。
这是刻意的 —— 界面代码里读越界比抛错常见。

## 语句分隔

同一行写多条语句用分号，主要用在 OML 的事件属性里：

```osl
let a = 1; let b = 2; print(a + b)
```

## 没有的东西

- 只有 `import` / `from ... import`，没有 `with`、`async/await`、装饰器、生成器。
- 没有 `del`、`assert`、`global` / `nonlocal`。
- 没有位运算。
- 没有正则表达式 —— 需要匹配就手写扫描或用字符串方法。

---

接着看：[函数与类](03-functions.md)。
