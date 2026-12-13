# 多文件模块

一个 `.osl` 写不下了就拆文件。OSL 1.1 支持 `import` 和 `from ... import`，模块在第一次
被导入时执行一次，结果缓存起来 —— 后面再导入拿到的是同一份。

这页讲三件事：导入怎么写、路径怎么解析、什么时候会踩到循环导入。

## 两种写法

```osl
import "lib/mathx.osl" as mathx
from "lib/mathx.osl" import double, area
from "lib/mathx.osl" import double as d
```

- `import "路径" as 名字`：整个模块变成一个命名空间对象，用 `名字.member` 访问。
- `from "路径" import a, b`：只取指定名字，可以 `as` 改名。
- 省略 `as` 时，名字取自文件名（去掉扩展名）。

```osl
import "lib/mathx.osl"          # 自动绑定到 mathx
print(mathx.double(21))
```

## 路径怎么解析

| 你写的 | 解析成 |
| --- | --- |
| `"lib/mathx.osl"` | 相对当前模块所在目录 |
| `"/home/user/lib/mathx.osl"` | 绝对路径 |
| `"~/lib/mathx.osl"` | `/home/user/lib/mathx.osl` |
| `"lib/mathx"` | 自动补 `.osl` |

"当前目录"取决于脚本从哪来：

- 应用脚本：`args.path` 所在目录，通常是 `/home/user`。
- 终端里 `osl file.osl`：入口文件所在目录。

!!! note "相对路径是相对文件，不是相对工作目录"

    这点跟 shell 不一样。A 目录的脚本 `import "lib/x.osl"`，解析成 `A/lib/x.osl`，
    跟你在哪个目录敲的命令无关。

## 导出规则

**模块顶层所有 `let` / `const` / `fn` / `class` 都是导出。** `export` 关键字可以写，
但不改变行为，只是给人看的标记：

```osl
export fn helper():
    return 1

const VERSION = "1.0"      # 一样会被导出
```

下划线开头的名字也会被导出 —— 命名约定上建议当成私有，但语言不管。[^private]

[^private]: 真要藏起来，只能放进函数内部，或者拆成两个模块。这套语言没有真正的访问控制，
    因为它是给单机玩具系统用的，不是给多人协作的库生态用的。

## 一个完整的例子

先写库，`~/Projects/lib/mathx.osl`：

```osl
const PI = 3.14159

fn double(n):
    return n * 2

fn area(r):
    return PI * r * r
```

再用它，`~/Projects/calc.osl`：

```osl
import "lib/mathx.osl" as mathx
from "lib/mathx.osl" import area

print(mathx.PI)
print(mathx.double(21))
print(area(2))
```

```bash
osl ~/Projects/calc.osl
```

两个 `import` 语句指向同一个文件，模块只执行一次，两种写法拿到的是同一份 `PI`。

## 缓存与循环导入

- 同一个路径只执行一次，之后 `import` 直接复用。
- 模块在**执行之前**就写进缓存，所以 A 导入 B、B 又导入 A 不会无限递归。
- 代价是循环的那一端可能看到一个还没填满的命名空间 —— 函数可能还不存在。
- 模块执行失败会从缓存里移除，下次导入重新尝试。

!!! warning "循环导入不会报错，只会拿到半成品"

    A 和 B 互相导入时，先启动的那个执行到一半，另一个能看到的只是它已经定义的部分。
    结果是"函数莫名其妙是 None"，而且没有任何报错。拆模块时尽量保持单向依赖。

## 和宿主的关系

模块是从虚拟文件系统读的，解释器通过 `loader` 拿源码：

```ts
interp.loader = (p) => (vfs.exists(p) && !vfs.isDir(p) ? vfs.read(p) : null);
interp.modulePath = '/home/user';
```

所以 `import` 读到的就是你在文件管理器里看到的那份文件 —— 你在 IDE 里改了 `mathx.osl`，
下次运行时生效，不需要重新构建。

## 限制

- 没有包管理器、没有版本约束、没有 `export default`。
- 路径区分大小写。
- 不能导入 `.oml`，也不能动态 `import(表达式)` —— 导入路径必须是字面量。

---

接着看：[标准库](06-stdlib.md)。
