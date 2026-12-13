# 异常与诊断

OSL 的异常模型很小：能抛的只有"错误"，抛出去之后要么被 `try` 接住，要么一路冒到最外层，
在窗口顶部显示成一段带栈的报错。这页讲清楚怎么抛、怎么接、以及出错时该看哪里。

## 抛出错误

```osl
raise "disk full"
raise ValueError("empty name")
raise TypeError("expected a number")
```

裸字符串会被当成 `type = Error` 的错误。字符串如果长得像 `"ValueError: 内容"`，
类型会被自动识别出来，这是为了兼容旧脚本的手写习惯。

内建四个构造器：`Error` `TypeError` `ValueError` `RangeError`。它们返回的是**错误对象**，
不是字符串，配合 `raise` 使用。

## throw：携带任意值

`raise` 只能抛错误 —— 任何值进去都会被包装成错误对象。如果你需要原样传一个值（比如
做非局部跳转），用 `throw`。解释器自己实现 `return` 走的就是这条路。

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
| `throw v` | **就是 `v` 本身**，不包一层 |

`throw` 并不绕过清理：`finally` 照样会跑，也照样能穿过函数调用。
如果一路没人接，最后会变成一条 `未捕获的 throw: …` 报错，而不是把裸值丢给宿主。

## 接住它

```osl
try:
    risky()
except e:
    print(e.type)      # "ValueError"
    print(e.message)   # "empty name"
    print(e.line)      # 抛出的源码行号
```

`e` 是错误对象，不是字符串（1.1 起）。但它同时可以当字符串用，拼接时取 `message`：

```osl
except e:
    print("caught: " + e)    # 输出 message
```

可用的字段：

| 字段 | 说明 |
| --- | --- |
| `e.type` | 错误类型名，例如 `ValueError` |
| `e.message` | 错误信息，不含栈 |
| `e.line` | 行号，取不到时为 `None` |
| `e.frames` | 调用栈帧，字符串数组 |

`finally` 是独立的子句，不管有没有异常都会执行：

```osl
try:
    doWork()
except e:
    print("failed: " + e)
finally:
    refresh()
```

`return` / `break` / `continue` 会**穿透** `try`，不会被 `except` 吞掉。也就是说
`try` 块里 `return` 了，函数就直接返回，`finally` 跑完就结束，不会进入 `except`。

!!! note "为什么要区分 raise 和 throw"

    `raise` 面向"出错"，`throw` 面向"跳转"。把两者分开，报错信息里就不会混进
    控制流的噪声，读栈的时候也更容易判断这次到底是真出错还是正常跳转。

## 栈长什么样

未捕获的异常离开解释器时，会补上调用栈：

```
ValueError: deep (line 12)
    at inner (line 12)
    at outer (line 15)
    at <main>
```

行号取最近的语句或表达式位置，最多保留十二帧。应用启动失败时，窗口顶部会显示完整信息；
在终端里跑 `osl file.osl`，则直接打印到终端。

## 常见的运行时错误

下面这张表覆盖了九成的报错。左边是信息，右边是原因 —— 大部分都是"名字没声明"和"拼错"。

| 信息 | 原因 |
| --- | --- |
| `Name 'x' is not defined` | 变量没声明，或拼错了 |
| `Cannot assign to constant 'x'` | 给 `const` 赋值 |
| `Expected a number but got str` | 拿不可解析的字符串做算术 |
| `X object has no attribute 'y'` | 实例上没这个字段或方法 |
| `'None' is not callable` | 调用了不存在的成员，常见于方法名拼错 |
| `Execution limit reached — possible infinite loop` | 超过步数上限 |
| `Maximum recursion depth (180) exceeded` | 递归太深 |

!!! tip "先怀疑名字，再怀疑逻辑"

    `'None' is not callable` 几乎总是拼错方法名 —— 取不到成员时返回 `None`，调用 `None`
    就成了这句。看到它，先去核对方法名，别急着查逻辑。

## 执行限制

放在浏览器主线程里的解释器必须有刹车，否则一段死循环能把整页卡死。默认两道上限：

| 限制 | 默认值 | 说明 |
| --- | --- | --- |
| 步数 | 4,000,000 | 每求值一次记一步，超限即中止 |
| 递归深度 | 180 | 函数调用嵌套层数 |
| 序列化深度 | 8 | OML 的 `For` 数据签名，超过就截断成 `…` |

这些数字都能按实例调整。宿主创建解释器时可以传选项，并挂一个进度钩子 —— 长任务靠它
报进度或者主动中断：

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

`onTick` 里抛出的任何异常都会中止本次执行。`requestCancel()` 适合绑在一个取消按钮上；
`run()` 开始时会自动清掉取消标记，所以同一个实例可以反复用。

## 调试

没有断点，但有四种便宜的手段：

```osl
print(type(value))          # 先确认类型，再确认值
console.log("state", value) # 写进终端输出
ui.toast("reached here")    # 界面上的即时反馈
```

在终端里直接跑脚本最快：

```bash
osl ~/Projects/hello.osl
```

窗口内脚本出错时，错误会显示在窗口顶部，可以滚动查看，同时打印到浏览器控制台。
控制台里的前缀是 `[OSL:应用id]`，OML 求值错误是 `[OSL]`，同一条消息 1.5 秒内只打印一次 ——
这样界面每帧刷新时的重复报错不会把控制台刷爆。

---

接着看：[多文件模块](05-modules.md)。
