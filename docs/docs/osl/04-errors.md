# 异常与诊断

OSL 的异常模型很小：能抛的只有"错误"，抛出去要么被 `try` 接住，要么一路冒到最外层，
在窗口顶部显示成一段带栈的报错。这页讲怎么抛、怎么接、出错时看哪里。

## 抛出

=== "三种写法"

    ```osl
    raise "disk full"                  # type = Error
    raise ValueError("empty name")
    raise TypeError("expected a number")
    ```

    裸字符串会被当成 `Error` 类型的错误。字符串如果长得像 `"ValueError: 内容"`，
    类型会被自动识别 —— 这是为了兼容旧脚本的手写习惯。

=== "四个构造器"

    `Error` `TypeError` `ValueError` `RangeError`

    它们返回的是**错误对象**，不是字符串，配合 `raise` 使用。错误对象本身也能当字符串拼，
    拼的时候取 `message`。

## throw：携带任意值

`raise` 只能抛错误 —— 任何值进去都会被包装成错误对象。需要原样传一个值时用 `throw`，
它主要用于非局部跳转（解释器实现 `return` 走的就是这条路）。

```osl
try:
    throw {"kind": "ret", "value": 42}
except e:
    print(e.kind)      # ret，e 就是那个字典本身
    print(e.value)     # 42
```

两者的差别只有一处，就是 `except e` 里的 `e` 是什么：

| 语句 | `e` 是什么 |
| --- | --- |
| `raise x` | 错误对象：`e.type` / `e.message` / `e.line` / `e.frames` |
| `throw v` | 就是 `v` 本身，不包一层 |

`throw` 仍会执行 `finally`，也仍能穿透函数调用。一路没人接时变成 `未捕获的 throw: …` 报错，
而不是把裸值丢给宿主。

## 捕获

=== "字段"

    ```osl
    try:
        risky()
    except e:
        print(e.type)      # "ValueError"
        print(e.message)   # "empty name"
        print(e.line)      # 抛出的源码行号
    ```

    | 字段 | 说明 |
    | --- | --- |
    | `e.type` | 错误类型名 |
    | `e.message` | 错误信息，不含栈 |
    | `e.line` | 行号，取不到时为 `None` |
    | `e.frames` | 调用栈帧，字符串数组 |

    `e` 是错误对象，不是字符串（1.1 起）。但可以当字符串用：
    `print("caught: " + e)` 输出的是 message。

=== "finally"

    ```osl
    try:
        doWork()
    except e:
        print("failed: " + e)
    finally:
        refresh()
    ```

    不管有没有异常都会执行。

=== "穿透"

    `return` / `break` / `continue` 会**穿透** `try`，不会被 `except` 吞掉。`finally` 照常执行，
    然后继续往外走。

## 栈追踪

未捕获的异常离开解释器时补上调用栈：

```
ValueError: deep (line 12)
    at inner (line 12)
    at outer (line 15)
    at <main>
```

行号取最近的语句或表达式，最多保留十二帧。应用启动失败时窗口顶部显示完整信息；
终端里 `osl file.osl` 直接打印到终端。

## 常见的运行时错误

| 信息 | 原因 |
| --- | --- |
| `Name 'x' is not defined` | 变量没声明，或拼错 |
| `Cannot assign to constant 'x'` | 给 `const` 赋值 |
| `Expected a number but got str` | 拿不可解析的字符串做算术 |
| `X object has no attribute 'y'` | 实例上没这个字段或方法 |
| `'None' is not callable` | 调用了不存在的成员，常见于方法名拼错 |
| `Execution limit reached` | 超过步数上限 |
| `Maximum recursion depth (180) exceeded` | 递归太深 |

!!! tip "先怀疑名字，再怀疑逻辑"

    `'None' is not callable` 几乎总是拼错方法名 —— 取不到成员返回 `None`，调用它就成这句。
    看到它先去核对方法名。

## 执行限制

放在浏览器主线程里的解释器必须有刹车，否则一段死循环能卡死整页。默认两道上限：

| 限制 | 默认值 | 说明 |
| --- | --- | --- |
| 步数 | 4,000,000 | 每求值一次记一步，超限即中止 |
| 递归深度 | 180 | 函数调用嵌套层数 |
| 序列化深度 | 8 | OML 的 `For` 数据签名，超过截断成 `…` |

宿主创建解释器时可以传选项，并挂一个进度钩子：

```ts
const interp = new Interpreter({}, {
  maxSteps: 200_000_000,
  maxDepth: 800,
  tickEvery: 50_000,                      // 每约 0.1 秒回调一次
  onTick: (steps, line) => {
    if (tooLong()) throw new Error("超时");
  },
});
interp.requestCancel();                   // 下一次 tick 抛「执行已取消」
```

`onTick` 里抛出的任何异常都会中止执行。`requestCancel()` 适合绑在取消按钮上；
`run()` 开始时会自动清掉取消标记，同一个实例可以反复用。

!!! note "自举时这两个数字要调"

    四百万步对编译后端够用，对自举解析器几秒就爆。自举实例设成两亿并配实际耗时看门狗，
    细节见[自举](../impl/bootstrap.md)。

## 调试

没有断点，但有四种便宜手段：

```osl
print(type(value))          # 先确认类型，再确认值
console.log("state", value) # 写进终端输出
ui.toast("reached here")    # 界面上的即时反馈
```

终端里跑脚本最快：

```bash
osl ~/Projects/hello.osl
```

窗口内出错时，错误显示在窗口顶部并可滚动，同时打印到浏览器控制台。控制台前缀是
`[OSL:应用id]`，OML 求值错误是 `[OSL]`，同一条消息 1.5 秒内只打一次 ——
界面每帧刷新时的重复报错不会刷爆控制台。

---

接着看：[多文件模块](05-modules.md)。
