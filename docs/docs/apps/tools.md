# 小工具

这一页收着几个不需要单独成页的应用：监视器、日志、计算器、图片查看器、关于、语言文档，
以及给新应用抄底子的 hello 模板。

## 系统监视器

`monitor` 是只读面板，全部数据来自 `sys.metrics()` 与 `fs` 统计。

| 区块 | 内容 |
| --- | --- |
| 概览 | 运行时长、存储占用、文件数、已装应用数 |
| 窗口 | 当前所有窗口，可聚焦、最小化、关闭 |
| 进程 | 每个打开窗口一条，状态分 running / minimized |
| 负载 | 窗口数与文件数折算的粗略指标 |

没有真正的 CPU 采样 —— 浏览器里拿不到。所以"处理器"那一栏是窗口与文件数量的抽象值，
写在界面上也标明了是估算。

## 日志

`logs` 读内核的环形缓冲，最多 400 条，最新在上。

| 级别 | 来源 |
| --- | --- |
| `system` | 启动 |
| `app` | 应用打开 / 关闭 |
| `error` | 脚本异常、`runScript` 失败 |
| `notice` | 系统通知 |

顶部可以按级别过滤。应用自己也能写：`sys.log("info", "hello")`，
读用 `sys.logs(50)`，清空用 `sys.clearLogs()`。

## 计算器

`calculator` 有基本四则、百分比、正负号、退格，以及一组函数键：三角、反三角、对数、
开方、幂、倒数。历史记录显示在下方，点条目可以取回结果。

表达式求值用的是 OSL 的 `eval`，所以优先级与语言一致 —— 不会出现"界面算的和脚本算的不一样"。

## 图片查看器

`viewer` 打开虚拟文件系统里的图片。

- 缩放：滚轮或按钮，支持适应窗口。
- 拖动平移。
- "设为壁纸"把当前图写进设置，桌面立刻换。
- "在文件管理器中打开"跳到它所在目录。

打开的图片如果是 data URL（比如从剪贴板来的），也能正常显示。

## 关于

`about` 显示名字、版本、代号、构建号，以及一行技术栈摘要：

```
osk 1.1.0       内核
osh 1.1         外壳
OSL 1.1 · OML 1.1
OWM             窗口管理
IndexedDB       文件系统
```

数字都不是写死的：版本来自 `brand.osl`，构建号来自 `/etc/apps-seed`。

## 语言文档

`docs` 读 `/usr/share/doc/` 下的 Markdown，是系统内自带的一份语言参考。它和这套在线文档同源，
只是排版由系统自己的 Markdown 渲染器处理（词法级，支持标题、列表、代码块、分隔线）。

左侧是章节列表，右侧正文，顶部有"编辑源文件"入口 —— 直接跳到 IDE 打开那份 `.md`。

## hello

`hello` 是最小可运行应用，64 行，每行都有注释，用来抄底子。

```
/usr/share/apps/hello/
  hello.oml    一个窗口、一行文本、两个按钮
  hello.osl    一个计数器与两个函数
```

界面部分：

```xml
<Window title="Hello, OSL" width="420" height="260">
  <VBox pad="16" gap="10">
    <Label text="{t('{0} clicks', count)}"/>
    <HBox>
      <Button text="点我" variant="primary" onclick="bump()"/>
      <Button text="清零" onclick="reset()"/>
    </HBox>
  </VBox>
</Window>
```

逻辑部分：

```osl
let count = 0

fn bump():
    count += 1

fn reset():
    count = 0
```

事件处理完会自动刷新一次，所以函数里不用写 `refresh()`。这就是 OML 与 OSL 之间最小的闭环。

!!! tip "做自己的应用"

    1. `mkdir /usr/share/apps/mine`
    2. 复制 hello 的两个文件，改成 `mine.oml` / `mine.osl`
    3. 在 `/etc/apps.json` 加一条 `{ "id": "mine", "name": "我的应用" }`
    4. 运行 `sys.reloadApps()`，开始菜单里就有了

    没有打包、没有签名、没有安装步骤。
