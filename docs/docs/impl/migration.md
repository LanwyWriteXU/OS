# 从 1.0 到 1.1

1.1 修掉了一批语言层面的设计缺陷。多数脚本不用改，但下面几条是行为变化 ——
升级时对着看一眼，比事后猜错误信息快得多。

## 先改名

系统从「Origin System」改成 **Oriel System**（建筑上向外凸出的窗），缩写还是 **OS**。
三门语言的全称跟着换词头，缩写不动：

| 旧 | 新 |
| --- | --- |
| OS — Origin System | OS — Oriel System |
| OSL — Origin Software Language | OSL — Oriel Software Language |
| OML — Origin Markup Language | OML — Oriel Markup Language |
| OWM — Origin Window Manager | OWM — Oriel Window Manager |

`1.1 (Origin)` 作为版本代号保留。页面里的 `window.OS` 还能用，另外多了一个
`window.Oriel` 指向同一个对象，老调试脚本不用改。

已安装的系统里，`/etc/os-release`、`/etc/motd`、欢迎文档、笔记示例会在下次启动时按新名字
刷新 —— 前提是这些文件还是出厂原样，手改过的保持不动。

## 会破坏老代码的六件事

### 1. `=` 不再隐式创建变量

```osl
# 1.0：合法，悄悄创建全局变量
# 1.1：抛 Name 'x' is not defined
x = 1

# 正确写法
let x = 1
x = 2
```

影响所有"第一次赋值就当声明"的写法。最常见的现场是函数里忘了 `let`：

```osl
fn f():
    counter = 0      # 1.1 报错，改成 let counter = 0
```

### 2. `const` 真的不可改了

```osl
const LIMIT = 10
LIMIT = 20           # 1.1：Cannot assign to constant 'LIMIT'
```

### 3. `except e:` 绑的是错误对象

```osl
except e:
    print("caught: " + e)   # 还能用，拼字符串时取 message
    print(e.type)           # 新增：错误类型
    print(e.message)        # 新增
```

依赖 `e` 是字符串的代码要改，比如 `len(e)` 得写成 `len(e.message)`。

### 4. `None + 数字` 会抛错

```osl
let total = None
total + 1            # 1.0 返回 None，1.1 抛 Cannot add None to a number
```

给个初值就好：`let total = 0`。

### 5. `if` 变成真的挂载/卸载

```xml
<Panel if="{open}">…</Panel>
```

条件为假时子树从 DOM 移除，里面的输入内容、滚动位置一起没。想保留状态请换
`visible="{open}"`。

### 6. 桌面图标来自文件系统

1.0 的桌面图标是 `shell.osl` 里写死的应用列表；1.1 改成读 `/home/user/Desktop`：

- 每一项是真实文件或目录；
- `*.desktop` 文件是快捷方式，内容是应用 id（比如 `terminal`）；
- 右键能新建快捷方式、重命名、复制、删除。

旧版本写的 `deskApps` 变量没了，自定义过桌面逻辑的脚本要迁到 `deskIcons`。

## 新增能力

这些不破坏兼容，可以放心用：

| 能力 | 说明 |
| --- | --- |
| `import` / `from ... import` | 多文件模块，见 [多文件模块](../osl/05-modules.md) |
| 小写字面量 | `true` `false` `nil` `null` 与 `True` `False` `None` 等价 |
| 块体匿名函数 | `fn(a):` 加缩进，返回函数 |
| `class A extends B` | 继承真正生效（以前语法解析完就丢了） |
| 错误栈 | 未捕获异常附带调用栈帧 |
| `<For key="…">` | 列表增量更新，保住行内焦点和滚动位置 |
| 多语言 | `t()` / 自动翻译 / 设置项 `lang` |
| `time.parts` `time.make` `time.intl` | 日历与本地化时间 |
| 新应用 | Notes、Calendar、Monitor |

## 升级自检清单

1. 搜索所有"没声明就赋值"的变量，补 `let`。
2. 搜索依赖 `except e` 是字符串的代码，改成 `e.message`。
3. 检查所有用 `if` 控制的面板，确认真的希望卸载（否则换 `visible`）。
4. 自定义过桌面的，迁到 `deskIcons`。
5. 跑一遍构建，确认类型检查过。

---

接下来做什么，看[编码计划](plan.md)。
