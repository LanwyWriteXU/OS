# 函数与作用域

假设你在写计算器，每按一个数字都要做同一件事：取出当前显示的值、拼接、写回。这段逻辑
在十个按钮的处理函数里各写一遍，改一处就要改十处。函数解决的正是这个问题：给一段逻辑
起个名字，需要时调用。

这页从函数写到类，中间会详细讲作用域 —— 它是 1.1 改动最大的地方，也是"变量莫名其妙
是 `None`"这类问题的根源。

## 定义与调用

```osl
fn greet(who, punct = "!"):
    return "hello " + who + punct

print(greet("osl"))        # hello osl!
print(greet("osl", "?"))   # hello osl?
```

`fn` 引出定义，冒号后是缩进的函数体，`return` 交回结果。没有返回值时函数返回 `None`。

传参规则只有三条，都很宽松：

- 默认值在**调用时**求值，可以引用前面的参数：`fn area(w, h = w)` 是合法的。
- 没有关键字参数。多传的实参被丢掉，少传的补 `None`，两种情况都不报错。
- 参数按位置对应，顺序不能变。

宽松是有意的：改一个函数的参数列表时，不必同时修改所有调用点。代价是拼错参数名时可能
静默跑完，所以调试时值得先打印一次类型：

```osl
print(type(value))    # 确认拿到的真是数字
```

## 作用域：三条规则

作用域决定"这个名字在哪里有效"。OSL 的规则少到可以一次说完，但每条都有具体的后果。

| 写法 | 作用 |
| --- | --- |
| `let x = 1` | 在当前块创建名字，块结束就消失 |
| `x = 2` | 只修改已存在的绑定，找不到就报错 |
| `const X = 1` | 创建不可改的绑定，再赋值报错 |

第二条是 1.1 的核心变化。在 1.0 里，`x = 2` 会悄悄创建一个变量；现在它只会去找最近的
已有绑定。如果你从旧代码搬来一段脚本，看到这样的报错：

```
Name 'x' is not defined — use 'let x = …' first
```

原因就是第一次赋值被当成了修改。补上 `let` 即可。

这套规则让"变量从哪来"变得可追踪。下面这段代码是合法的，因为 `add` 改的是外层的 `total`：

```osl
let total = 0

fn add():
    total += 1     # 找到外层的 total，改它

fn local():
    let total = 0  # 这个才是新变量，遮蔽外层
    total = 1
```

`local()` 里的两行操作的是它自己的 `total`，外面的不受影响。**声明的位置决定了改的是谁**，
这是读这类代码时唯一要留意的。

=== "块不开新作用域"

    `if` / `for` / `while` / `try` 都不创建新作用域，它们与函数体共用一层：

    ```osl
    if ready:
        let tmp = 1
    print(tmp)      # 1
    ```

    好处是"在分支里初始化、到外面用"不需要多声明一次。代价是 `tmp` 会一直活到函数结束，
    循环里声明的变量也是。

=== "在循环里声明"

    ```osl
    for i in range(3):
        let label = "第 " + str(i) + " 次"
    print(label)    # 第 2 次
    ```

    每次循环都会重新 `let`，所以 `label` 在循环结束后保留的是最后一次的值。
    这跟"循环变量活到循环之后"是同一条规则。

## 闭包

函数会记住它被定义时的环境。这不是语法特性，而是"环境对象跟着函数走"的直接结果。

```osl
fn counter():
    let n = 0
    return fn():
        n += 1
        return n

let c = counter()
print(c())    # 1
print(c())    # 2

let d = counter()
print(d())    # 1，独立的一份
```

每次调用 `counter()` 都会创建一个新的环境，`n` 是那个环境里的变量。所以 `c` 和 `d`
互不干扰。

闭包最常用的地方是事件处理：把当时的上下文一起装进去，事件触发时还能拿到。

```osl
for item in items:
    ui.menu([{"label": "删除", "id": item.id}], fn(it):
        deleteById(it.get("id"))
    )
```

!!! warning "循环变量的晚绑定"

    ```osl
    let fs = []
    for i in range(3):
        fs.append(x => i)
    print(fs[0](0))    # 3，不是 0
    ```

    三个函数共享同一个 `i`，而循环结束后 `i` 的值是 3。想让每个函数记住当时的数字，
    在循环体里先 `let v = i`，再在函数里用 `v`。这个坑在几乎所有支持闭包的语言里都存在。

## 类

类是"带方法的字典"，语法和 Python 接近，但有两处不同。

```osl
class Point:
    fn init(x, y):            # 构造函数，self 自动注入
        self.x = x
        self.y = y

    fn length():
        return math.sqrt(self.x * self.x + self.y * self.y)

let p = Point(3, 4)
print(p.length())    # 5
```

读这段代码要注意三件事：

- **方法定义不写 `self`。** 调用时自动注入，第一个参数就是实例。这和 Python 相反，
  少写一个参数，也少一处出错机会。
- **构造函数可以叫 `init`。** `__init__` 和 `constructor` 也认，三个名字等价。
- **字段是动态的。** 不需要预先声明，`self.anything = 1` 当场有效。

属性读取先找字段，再找方法。字段名和方法名撞了时字段优先 —— 但不要这么写，读代码的人
会以为在调方法。

### 继承

```osl
class Shape:
    fn kind():
        return "shape"
    fn describe():
        return "a " + self.kind()

class Circle extends Shape:
    fn kind():
        return "circle"

print(Circle().describe())    # a circle
```

方法查找沿父链往上走，`init` 也一样。但**没有 `super`**：子类要复用父类实现，只能重写，
或者把公共部分抽成普通函数。

这不是省事，是取舍。解释器自身只有一层继承需求，为了这个需求去实现 MRO、显式绑定、
多级调用，成本远大于收益。

## 递归与上限

```osl
fn fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
```

递归深度默认一百八十层，超过时抛 `Maximum recursion depth (180) exceeded`。

这个数字是护栏，不是物理极限：宿主实际能到一千八百层左右，但那时是 JavaScript 的栈溢出，
拿到的是 `RangeError`，栈帧也丢了。想在宿主侧调高，见[执行限制](04-errors.md#执行限制)。

## 函数是值

函数可以放进列表、当参数、当返回值，这一点决定了标准库里的 `map` / `filter` / `sort`
能这么写：

```osl
let nums = [3, 1, 2]
print(nums.map(x => x * 10))        # [30, 10, 20]
print(nums.sort((a, b) => a - b))   # 原地排序，返回 None
```

三种匿名函数写法按从短到长：

```osl
let double = x => x * 2
let add = (a, b) => a + b
let make = fn(a):
    let base = a * 10
    return fn(b):
        return base + b
```

前两种是单表达式，第三种带缩进块。块体匿名函数是 1.1 新增的，有一个已知限制：
它只能出现在块的最后一条语句位置，见 [AST 契约](../impl/ast.md#已知缺陷)。

## 小结

- 函数把重复逻辑收成一处：`fn` 定义，`return` 交回结果。
- `let` 创建、`=` 修改、`const` 冻结；块不开新作用域，声明位置决定改的是谁。
- 闭包记住定义时的环境，每个调用一份；循环里的闭包会晚绑定。
- 类的方法不写 `self`，构造函数可以叫 `init`，字段动态，继承没有 `super`。
- 递归有深度上限，函数可以当值传递。

## 练习

1. 写一个 `makeCounter(start)`，返回的函数每次调用都从 `start` 开始往上加。
2. 下面这段为什么打印 `3 3 3`？改成打印 `0 1 2`。
   ```osl
   let fs = []
   for i in range(3):
       fs.append(x => i)
   for f in fs:
       print(f(0))
   ```
3. 给 `Point` 加一个 `add(other)` 方法，返回一个新的点，而不是修改自己。
