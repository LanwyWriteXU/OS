# 语法

这页把 OSL 的语法一次讲完：怎么写语句、怎么写字面量、运算符谁先算、循环怎么写。
读完你应该能看懂系统里任何一份 `.osl` 源码。

## 块、缩进、冒号

```osl
let a = 1
if a > 0:
    print("positive")
else:
    print("non-positive")
```

冒号是"一个块开始了"，下一行必须缩进。缩进多少不重要，重要的是**同一个块里必须一致**：
四空格和 Tab 都能用，混着来会报 `Inconsistent indentation`。[^indent]

块也可以写在一行里，适合很短的分支：

```osl
if a > 0: print("yes")
```

括号里的换行不产生语句边界，所以长表达式和长列表可以自由折行：

```osl
let items = [
    "a",
    "b",
]
```

[^indent]: 缩进敏感的语言里，混用空格和 Tab 是最难查的一类错误，因为肉眼看不出来。
    编辑器里统一用四空格，IDE 的 Tab 键也是插入四空格。

## 字面量

```osl
let n = 42
let f = 3.14
let big = 1_000_000        # 下划线只是给人看的
let exp = 1.5e3            # 1500
let s1 = "double"
let s2 = 'single'          # 两种引号等价
let multi = """第一行
第二行"""                   # 三引号保留换行
let mixed = ["a", 1, True, None]
let dict = {"name": "origin", "version": 1.1, 42: "answer"}
```

数字只有一种类型（双精度），`42` 和 `42.0` 在语言里是同一个值，`type()` 会按有没有小数位
分别报 `int` / `float` 只是为了显示好看。

### 插值字符串

`f"..."` 里的花括号会被求值：

```osl
let name = "origin"
print(f"hello {name}, {1 + 2}")   # hello origin, 3
print("literal {braces}")          # 原样输出，没写 f 就不插值
print(f"escaped {{brace}}")        # escaped {brace}
```

花括号里可以写任意表达式，包括调用：`f"共 {len(items)} 项"`。要输出真的花括号，
写两个：`{{` 和 `}}`。

## 运算符谁先算

| 优先级 | 运算符 |
| --- | --- |
| 1（最高） | `()` `[]` `.` 调用 `f(x)` |
| 2 | `**`（右结合） |
| 3 | 一元 `-` `+` `not` `!` |
| 4 | `*` `/` `//` `%` |
| 5 | `+` `-` |
| 6 | `<` `<=` `>` `>=` `in` `not in` `is` `is not` |
| 7 | `and` `&&` |
| 8 | `or` `\|\|` |
| 9（最低） | 三元 `a if cond else b`、`cond ? a : b` |

赋值运算符：`=` `+=` `-=` `*=` `/=` `%=` `**=`。

`and` / `or` 是短路求值，并且返回**操作数本身**，不是布尔值 —— 跟 Python 一样。
这条特性最常用的写法是给默认值：

```osl
let label = name or "anonymous"    # name 是空字符串时取后者
```

!!! note "短路返回操作数，不是 True / False"

    `1 and 2` 的结果是 `2`，`None or "x"` 的结果是 `"x"`。所以拿 `and` / `or` 做
    取值是合法的，但别拿它当"求布尔"用 —— 真要布尔请套 `bool(...)`。

## 控制流

```osl
if score >= 90:
    grade = "A"
elif score >= 80:
    grade = "B"
else:
    grade = "C"

while n < 10:
    n += 1

for i in range(3):
    print(i)

for key, value in {"a": 1, "b": 2}:
    print(key + "=" + str(value))

for index, item in enumerate(items):
    print(str(index) + ": " + item)

for i in range(10):
    if i == 3:
        continue
    if i == 6:
        break
```

`for` 有两种写法：单个变量拿值，两个变量拆 `[键, 值]` 或 `[下标, 值]`。
没有 `for ... in ... else`，也没有 `switch`，多分支就用 `if / elif`。

三个容易踩的点：

1. **遍历的是副本。** `for` 开始时会复制一份可迭代对象，循环体里改原列表不影响本次遍历。
2. **循环变量活到循环之后。** 循环结束后 `i` 还在，值是最后一次的，跟 Python 一样。
3. **闭包是晚绑定。** 循环里创建的匿名函数看到的是最后一次的值，想固定住就先 `let v = i`。

!!! warning "循环里建函数，记得先落一份"

    ```osl
    let fs = []
    for i in range(3):
        fs.append(fn(): return i)
    print(fs[0]())    # 3，不是 0
    ```

    三个函数共用同一个 `i`。改成 `let v = i` 再捕获，才会得到 0、1、2。

## 取元素与切片

```osl
let xs = [10, 20, 30, 40]
print(xs[0])         # 10
print(xs[-1])        # 40，负数从末尾数
print(xs[1:3])       # [20, 30]，左闭右开
print("origin"[1:4]) # rig
```

越界不报错：列表返回 `None`，字符串返回 `""`。往不存在的下标赋值也不报错，只是被忽略
（列表不会自动扩容）。这一条是刻意的 —— 界面代码里读越界比抛错更常见。

## 赋值与语句分隔

```osl
obj.field = 1
dict["key"] = 2
list[0] += 5
obj.count += 1
```

赋值目标只求值一次，所以 `nextObj().count += 1` 里的 `nextObj()` 只调用一次。

同一行写多条语句用分号隔开，主要用在事件属性里（OML 里写不下多行时）：

```osl
let a = 1; let b = 2; print(a + b)
```

## 没有的东西

这些在别的语言里有，OSL 刻意不做：

- 只有 `import` / `from ... import`，没有 `with`、`async/await`、装饰器、生成器。
- 没有 `del`、`assert`、`global` / `nonlocal`。
- 没有位运算。
- 没有正则表达式 —— 需要匹配就手写扫描，或者用字符串方法。

---

接着看：[函数与类](03-functions.md)。
