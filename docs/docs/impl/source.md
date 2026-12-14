# 源码链路

先回答一个具体的问题：你在文件管理器里打开的那个 `/usr/share/os/shell.osl`，是哪一份？

它不是从网络下载的，也不是从磁盘读取的。它是**构建时**被打成字符串、**启动时**写进虚拟
文件系统[^vfs]的那一份。所以你改得动 —— 改的是内存里可写的副本，刷新一下桌面就变了。

这个系统没有"安装目录"，也没有运行时 `fetch`。整条链路只有四段。

[^vfs]: VFS 是 `Map<路径, 节点>`，读同步返回；写入先进队列，40 毫秒批量落进 IndexedDB。

```
构建期  Vite 的 ?raw ──► 字符串常量（进 bundle）
           │
启动期  Kernel.boot()
           ├─ seedSystemFiles()   写入 /usr/share/**、/etc/apps.json
           ├─ loadCatalogs()      /usr/share/i18n/*.json 覆盖内置词条
           └─ loadAppRegistry()   /etc/apps.json 覆盖内置元数据
           │
运行时  Kernel.open(app)
           ├─ 先 vfs.read()       ← 用户看到并编辑的就是这份
           └─ 再回退 bundle 常量  ← 文件被删掉时
```

## 构建期：把源码打成字符串

```ts
// src/core/kernel.ts 顶部
import shellOsl from '../system/shell.osl?raw';
```

- 17 个应用在 `src/apps/registry.ts` 顶部成对导入 `.oml` / `.osl`，组成 `APPS`。
- 对话框与右键菜单在 `src/oml/overlay.ts` 顶部导入。
- 图标用批量 glob 内联：

```ts
const modules = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw', import: 'default', eager: true,
});
```

`src/env.d.ts` 声明了 `*.osl?raw` / `*.oml?raw` 的模块类型。

!!! note "产物里只有一个网络请求"

    就是设置里的云端备份，而且手动点了才发。所以 `base: './'` 能部署到任意静态托管，
    不点备份就完全离线。

## 启动期：镜像写进 VFS

`Kernel.boot()` 开头的三步，顺序固定：

| 步骤 | 产物 |
| --- | --- |
| `seedSystemFiles()` | `/usr/share/{os,apps,i18n,icons,applications,doc}`、`/etc/apps.json` |
| `loadCatalogs()` | `/usr/share/i18n/*.json` 浅合并到内置词条 |
| `loadAppRegistry()` | `/etc/apps.json` 覆盖名称 / 图标 / 尺寸 / 隐藏 |

写入顺序同样固定：建目录 → 逐应用写 `.osl` / `.oml` → 元数据（`app.json` 与
`/etc/apps.json` 只在缺失时创建）→ README → shell 四件套 → `lib/markdown.osl` →
`brand.osl` → 语言包 → 全部图标 → 语言参考文档 → 模板应用 `hello` → 保存文件清单 →
写 `/etc/apps-seed`。

`/etc/apps-seed` 只记录这一版的构建号，不参与覆盖判定。它只是给 `sys.build()` 和关于窗口
用的标签。

!!! note "窗口尺寸写在应用自己的 OML 里"

    根元素 `<Window width height min-width min-height>` 决定窗口打开多大、能缩到多小。
    `/etc/apps.json` 不再抄一份（读到 `version < 2` 时会剥掉内置应用的尺寸字段，保留
    id / name / icon / hidden）。

    出厂值只有一个来源：应用自己的 OML。注册表仍可为单次安装覆盖尺寸，但那不是常态。

## 运行时：文件优先

```ts
const shellOslSrc = this.vfs.exists('/usr/share/os/shell.osl')
  ? this.vfs.read('/usr/share/os/shell.osl') : shellOsl;
```

bundle 里的字符串只是回退值。模块加载同理：`interp.loader` 直接指向 VFS，所以
`import "lib/x.osl"` 拿到的也是改过的那份。

两处例外，但同样遵循"文件优先"：

- **图标**：`setIconSource(name => resolveIcon(name))` 把查找重定向到
  `/usr/share/icons/<name>.svg`，带缓存，VFS 变更时失效。
- **语言包**：`loadCatalogs()` 把 `/usr/share/i18n/*.json` 合并进内置目录，
  改完调 `i18n.reload()` 生效。

## 改哪个文件，怎么生效

| 想改 | 文件 | 生效方式 |
| --- | --- | --- |
| 桌面 / 任务栏 / 开始菜单 | `/usr/share/os/shell.oml`、`shell.osl` | 刷新页面 |
| 对话框、右键菜单 | `/usr/share/os/dialog.oml`、`menu.oml` | 刷新页面 |
| 单个应用 | `/usr/share/apps/<id>/<id>.{oml,osl}` | 关掉窗口重开 |
| Markdown 渲染 | `/usr/share/os/lib/markdown.osl` | 重开应用 |
| 图标 | `/usr/share/icons/<name>.svg` | 刷新页面 |
| 语言包 | `/usr/share/i18n/*.json` | `i18n.reload()` |
| 语言参考 | `/usr/share/doc/*.md` | 重开语言文档 |
| 应用注册表 | `/etc/apps.json` | `sys.reloadApps()` |

## 身份只写一份

名字、版本、代号只出现在 `/usr/share/os/brand.osl`：

```osl
let NAME = "Oriel"
let QUALIFIER = "System"
let VERSION = "1.1"
let CODENAME = "Origin"
```

- OSL 应用直接 `import "/usr/share/os/brand.osl" as brand`。
- 宿主侧（`/etc/os-release`、motd、终端的 `uname` / `ver` / `sw_vers` / `fastfetch`、
  通知标题）用 `core/brandfile.ts` 的 `parseBrand()` 读同一份文件。
- 构建号不是常量：`brand.versionLine()` 调 `sys.build()`，后者读 `/etc/apps-seed`。

改这四条并刷新，关于窗口、设置页、终端输出会一起变，不需要动任何 TypeScript。

---

下一半问题 —— 升级时怎么不冲掉你的改动 —— 见[覆盖与恢复](upgrade.md)。
