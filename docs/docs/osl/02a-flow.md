# 控制流与坑

条件、循环、取元素、以及写循环时最容易踩的三个坑。语法的最小单位在[语法](02-syntax.md)。

## 条件

```osl
if score >= 90:
    grade = "A"
elif score >= 80:
    grade = "B"
else:
    grade = "C"
```

没有 `switch`，多分支就用 `elif`。三元可以在单行里选值：

```osl
let label = "big" if n > 100 else "small"
let same = n > 100 ? "big" : "small"      # 两种写法等价
```

## 循环

=== "while"

    ```osl
    while n < 10:
        n += 1
    ```

=== "for 单变量"

    ```osl
    for i in range(3):
        print(i)

    for ch in "abc":
        print(ch)
    ```

=== "for 拆包"

    ```osl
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

    没有 `for ... else`，也没有标签跳转。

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

    循环不开新作用域，所以 `i` 一直活到函数结束。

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

=== "越界"

    越界不报错：列表返回 `None`，字符串返回 `""`。往不存在的下标赋值也被忽略
    （列表不自动扩容）。这是刻意的 —— 界面代码里读越界比抛错常见。

=== "切片边界"

    `[a:b]` 两端都可以省：`xs[:2]`、`xs[2:]`、`xs[:]`（浅拷贝）。负数下标同样可用，
    `xs[:-1]` 是去掉最后一个元素。

## 作用域提醒

`if` / `for` / `while` / `try` 都不开新作用域，`let` 会一直活到函数结束：

```osl
if ready:
    let tmp = 1
print(tmp)     # 1
```

所以"在分支里初始化、到外面用"不需要多声明一次。`let` / `=` / `const` 的区别在
[函数与类](03-functions.md#作用域三条规则)。
