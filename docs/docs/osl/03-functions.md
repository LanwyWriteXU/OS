# 函数与类

这页讲三件事：函数怎么写和怎么传参、作用域规则（1.1 改动最大的地方）、以及类。
如果你只关心"为什么我的变量报未定义"，直接跳到[作用域](#作用域三条规则)。

## 函数

```osl
fn greet(who, punct = "!"):
    return "hello " + who + punct

greet("osl")        # hello osl!
greet("osl", "?")   # hello osl?
```

三条规则，别的都没有：

- 默认值在**调用时**求值，并且可以引用前面的参数：`fn area(w, h = w)` 是合法的。
- 没有关键字参数。多传的实参直接丢掉，少传的补 `None` —— 都不报错。[^args]
- 不写 `return` 就返回 `None`。

[^args]: 这个宽松策略是为了让脚本改参数时不用同步改所有调用点。代价是拼错变量名可能
    静默跑完，所以调试时先 `print(type(value))` 看一眼。

## 匿名函数

三种写法，按从短到长：

```osl
let double = x => x * 2
let add = (a, b) => a + b
let make = fn(a):
    let base = a * 10
    return fn(b):
        return base + b
```

前两种是单表达式，第三种是块体（`fn(参数):` 后面跟缩进的若干行）。块体匿名函数是
1.1 新增的，之前只支持 `=>`。

!!! warning "块体匿名函数只能放在块的最后一条语句"

    这是解析器的一个已知缺陷：`fn(x):` 吃掉了块尾的换行，后面再跟一条语句就会报
    `Unexpected token`。写成 `return fn():` 这种收尾没问题，中间插一条就不行。
    细节见 [AST 契约](07-ast.md#已知缺陷)。

## 闭包

函数捕获定义处的作用域，并且能读写外层变量：

```osl
fn counter():
    let n = 0
    return fn():
        n += 1
        return n

let c = counter()
print(c())   # 1
print(c())   # 2
```

每次调用 `counter()` 都是一个新环境，`n` 各自独立。所以计数器之间互不干扰。

## 作用域三条规则

1.1 在这里改了不少，记住三条就够：

| 写法 | 作用 |
| --- | --- |
| `let x = 1` | 在当前块**创建**名字，块结束就消失 |
| `x = 2` | 只修改**已存在**的绑定，找不到就报错 |
| `const X = 1` | 创建不可改的绑定，再赋值报错 |

第二条是行为变化的重点：`x = 2` 不会顺手创建变量，也不会"逃"到外层新建一个。它只会去
找最近的已有绑定并改掉它。

```osl
let total = 0

fn add():
    total += 1        # 改的是外层那个 total，合法

fn reset():
    total = 0         # 也是改外层

fn local():
    let total = 0     # 这个才是新的局部变量，遮蔽外层
```

!!! warning "迁移提示"

    1.0 里 `x = 1` 会悄悄创建变量。从 1.1 起必须先 `let x = 1`，否则报
    `Name 'x' is not defined — use 'let x = …' first`。
    从旧版本搬脚本时，这是最常见的报错来源。

块的范围要说清楚：`if` / `for` / `while` / `try` **不**开新作用域，跟函数体共用一层。[^block]
所以下面这段是合法的：

```osl
if True:
    let v = 1
print(v)      # 1
```

[^block]: 不新开作用域是为了让"在 if 里初始化、到外面用"这种写法不用多声明一次。
    代价是块里的 `let` 会一直活到函数结束。

## 类

```osl
class Point:
    fn init(x, y):          # 构造函数，self 自动注入
        self.x = x
        self.y = y

    fn length():
        return math.sqrt(self.x * self.x + self.y * self.y)

    fn move(dx, dy):
        self.x += dx
        self.y += dy

let p = Point(3, 4)
print(p.length())    # 5
p.move(1, 1)
print(p.x)           # 4
```

读这段代码要注意三件事：

- **方法定义不写 `self`。** `self` 会自动注入，跟 Python 的显式 `self` 参数不同。
- **构造函数可以叫 `init`。** `__init__` 和 `constructor` 也认，三个名字等价。
- **字段是动态的。** 不用预先声明，`self.anything = 1` 当场有效。

属性读取的顺序是"先字段，再方法"。所以字段名和方法名撞了，字段赢 —— 但别这么写。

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

print(Circle().describe())   # a circle
```

方法查找沿父链往上走，`init` 也一样。但**没有 `super`** —— 想调用父类实现，只能在子类里
重新写一遍，或者把公共部分抽成普通函数。[^super]

[^super]: 这是刻意的简化。解释器本身只有一层继承需求，`super` 带来的
    MRO、显式绑定、多级调用都不是这套语言现在需要承担的成本。

## 递归有上限

```osl
fn fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)
```

递归深度默认一百八十层，超了抛 `Maximum recursion depth (180) exceeded`。
这个数字是保护浏览器主线程的护栏，不是物理极限 —— 宿主实测能到一千八百层左右，
但那是 JS 栈，溢出时拿到的是 `RangeError`，连栈帧都丢了。[^depth]

[^depth]: 宿主侧可以用 `new Interpreter({}, { maxDepth: 800 })` 调高，代价是出问题时
    更难定位。见 [异常与诊断](04-errors.md#执行限制)。

## 函数是值

可以放进列表、当参数、当返回值：

```osl
let ops = [x => x + 1, x => x * 2]
let value = 3
for op in ops:
    value = op(value)
print(value)   # 8
```

列表上的 `map` / `filter` / `sort` 收的都是函数值：

```osl
let nums = [3, 1, 2]
print(nums.map(x => x * 10))        # [30, 10, 20]
print(nums.sort((a, b) => a - b))   # 原地排序，返回 None
```

---

接着看：[异常与诊断](04-errors.md)。
