# 源码链路：从 bundle 到 VFS

先回答一个问题：你在文件管理器里打开的那个 `/usr/share/os/shell.osl`，到底是哪一份？

不是从网络下的，也不是从磁盘读的。它是**构建时**被打成字符串常量、**启动时**被写进虚拟
文件系统的。所以你能改它 —— 改的是内存里那份可写的副本，刷新一下桌面就变了。

这个系统没有"安装目录"，也没有运行时 `fetch`。整条链路只有四段，理解它就理解了这个系统
为什么"改完就能生效"。

```
构建期   vite 的 ?raw ──► 字符串常量（进 bundle）
            │
启动期   Kernel.boot()
            ├─ seedSystemFiles()   写入 /usr/share/**、/etc/apps.json
            ├─ loadCatalogs()      /usr/share/i18n/*.json 覆盖内置词条
            └─ loadAppRegistry()   /etc/apps.json 覆盖内置元数据
            │
运行时   Kernel.open(app)
            ├─ 先 vfs.read()       ← 用户看到并编辑的就是这份
            └─ 再回退 bundle 常量   ← 文件被删掉时
```

## 1. 构建期：把源码打成字符串

```ts
// src/core/kernel.ts 顶部
import shellOsl from '../system/shell.osl?raw';
import docOslZh from '../docs/osl.zh.md?raw';
```

- 17 个应用在 `src/apps/registry.ts` 顶部成对导入 `.oml` / `.osl`，组成 `APPS`；
- 对话框与右键菜单在 `src/oml/overlay.ts` 顶部；
- 图标用批量 glob 内联：

```ts
const modules = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw', import: 'default', eager: true,
});
```

`src/env.d.ts` 里声明了 `*.osl?raw` / `*.oml?raw` 的模块类型，TypeScript 才不报错。

!!! note "产物里只有一个网络请求"

    就是设置里的云端备份，而且你手动点才发。所以 `base: './'` 能部署到任意静态托管，
    不点备份就完全离线。

## 2. 启动期：镜像写进 VFS

`Kernel.boot()` 开头三步，顺序不能换：

| 步骤 | 位置 | 产物 |
| --- | --- | --- |
| `seedSystemFiles()` | `Kernel.seedSystemFiles()` | `/usr/share/{os,apps,i18n,icons,applications,doc}`、`/etc/apps.json` |
| `loadCatalogs()` | `Kernel.loadCatalogs()` | `/usr/share/i18n/*.json` 浅合并到内置词条 |
| `loadAppRegistry()` | `Kernel.loadAppRegistry()` | `/etc/apps.json` 覆盖名称/图标/尺寸/隐藏 |

写入顺序也是固定的：先建目录，再逐应用写 `.osl` / `.oml`，然后元数据（`app.json` 与
`/etc/apps.json` 只在缺失时创建，不覆盖用户编辑）、README、shell 四件套、
`lib/markdown.osl`、`brand.osl`、语言包、全部图标、语言参考文档、模板应用 `hello`，
最后 `manifest.save()` 并写 `/etc/apps-seed`。

`/etc/apps-seed` 只记录这一版的构建号，不参与覆盖判定 —— 它只是给 `sys.build()` 和
About 用的标签。

!!! note "窗口尺寸写在应用自己的 OML 里"

    根元素 `<Window width="…" height="…" min-width="…" min-height="…">` 决定窗口打开多大
    和能缩到多小；`/etc/apps.json` 不再抄一份（启动时读到 `version < 2` 会剥掉内置应用的
    四个尺寸字段，只留 id/name/icon/hidden）。

    **出厂值只有一个来源**：应用自己的 OML。注册表仍可为单次安装覆盖尺寸，但那不是常态。

VFS 本身是 `Map<path, FsNode>`（`src/core/fs.ts`）：读是同步的（OSL 是同步语言），写先进
队列，40 毫秒批量刷进 IndexedDB，所以刷新页面文件还在。

## 3. 运行时：文件优先

```ts
// 系统外壳
const shellOslSrc = this.vfs.exists('/usr/share/os/shell.osl')
  ? this.vfs.read('/usr/share/os/shell.osl') : shellOsl;

// 应用
const oslSrc = this.vfs.exists(oslPath) ? this.vfs.read(oslPath) : app.osl;
```

bundle 里的字符串只是**回退值**。模块加载同理：`interp.loader` 直接指向 VFS，所以
`import "lib/x.osl"` 拿到的也是改过的那份。

两处例外，但同样遵循"文件优先"：

- **图标**：`setIconSource(name => resolveIcon(name))` 把查找重定向到
  `/usr/share/icons/<name>.svg`，带缓存，VFS 变更时失效。
- **语言包**：`loadCatalogs()` 把 `/usr/share/i18n/*.json` 合并进内置目录，改完调
  `i18n.reload()` 生效。

## 4. 改哪个文件，怎么生效

| 想改 | 文件 | 怎么生效 |
| --- | --- | --- |
| 桌面 / 任务栏 / 开始菜单 | `/usr/share/os/shell.oml`、`shell.osl` | 刷新页面 |
| 对话框与右键菜单 | `/usr/share/os/dialog.oml`、`menu.oml` | 刷新页面 |
| 单个应用 | `/usr/share/apps/<id>/<id>.{oml,osl}` | 关掉窗口重开 |
| Markdown 渲染 | `/usr/share/os/lib/markdown.osl` | 重开应用（模块按解释器缓存） |
| 图标 | `/usr/share/icons/<name>.svg` | 刷新页面 |
| 语言包 | `/usr/share/i18n/*.json` | `i18n.reload()` 或刷新 |
| 语言参考 | `/usr/share/doc/*.md` | 重开 Language Docs |
| 应用注册表 | `/etc/apps.json` | `sys.reloadApps()` |

## 5. 身份只有一份

名字、版本、代号只写在 `/usr/share/os/brand.osl`：

```osl
let NAME = "Oriel"
let QUALIFIER = "System"
let VERSION = "1.1"
let CODENAME = "Origin"
```

- OSL 应用直接 `import "/usr/share/os/brand.osl" as brand`（About、Settings 已经这么用）。
- 宿主侧（`/etc/os-release`、motd、终端里的 `uname` / `ver` / `sw_vers` / `fastfetch`、
  通知标题）用 `core/brandfile.ts` 的 `parseBrand()` 读同一份文件，不再各写一遍。
- 构建号不是常量：`brand.versionLine()` 调 `sys.build()`，后者读 `/etc/apps-seed`。

改这四条并刷新，About、设置页、终端输出会一起变，不需要动任何 TypeScript。

## 6. 覆盖判定：谁动了这个文件

`SystemManifest`（`src/core/manifest.ts`）在 `/etc/system-manifest.json` 里记录每个系统文件的
FNV-1a 哈希，用来区分"出厂原样"和"用户改过"。

`install(path, content)` 只有四种结果：

| 现场 | 动作 | 返回 |
| --- | --- | --- |
| 文件不存在 | 写入 | `created` |
| 内容完全相同 | 只更新哈希 | `same` |
| 哈希等于记录值（没动过） | 用新 bundle 覆盖 | `updated` |
| 哈希不等于记录值（改过） | 保留 | `kept` |

判定只有一条路径：**内容不同、且哈希对不上，就是用户改的，保留**。没有 `force`，也没有
"发版时覆盖一轮"的例外。

## 7. 现在还有什么毛病

7.1–7.3 已经按第 8 节修完，7.4 还挂着。

**7.1 `force` 会在升级时冲掉用户改动 —— 已修。**
`install()` 不再接受 `force`：内容不同、哈希对不上就是 `kept`。以前每次 bump `BUILD` 都会把
用户改过的系统文件覆盖一轮，"升级不冲掉你的修改"只在两次发版之间成立；现在没有这个例外。

**7.2 seed 版本号是手写常量 —— 已修。**
`BUILD` 现在只做发布标签（About 的 `build N`、`/etc/os-release` 的 `BUILD_ID`），不再参与
覆盖判定。忘了 bump 的后果从"系统文件不更新"降级成"标签没变"，不会再遮蔽新 bundle。

**7.3 shell 挂载失败没有退路 —— 已修。**
以前 `mount()` 抛异常就直接 `return`，而 `installShortcuts()` 排在它后面 —— 结果是桌面半死、
快捷键一个没有。现在启动顺序是 `seedSystemFiles → installShortcuts/installFileDrop → mount`，
并且挂载失败会自动用出厂版本重试。

**7.4 状态只在编辑器里看得到 —— 待处理。**
编辑器打开系统文件时会标 `Factory` / `Modified` / `Update available`，但文件管理器和设置页
没有对应入口。用户改完 `shell.osl` 想回到出厂版，仍然得先想起来"这个文件被我改过"。

## 8. 目标链路

一句话原则：**用户改动永远优先，覆盖只发生在"你从没动过"的文件上。**

### 8.1 去掉 force

`manifest.ts` 现在只有一条路径：

```ts
if (exists) {
  const current = this.vfs.read(path);
  if (current === content) { this.hashes.set(path, contentHash(content)); return 'same'; }
  if (!this.isPristine(path)) return 'kept';
  this.vfs.write(path, content);
  this.hashes.set(path, contentHash(content));
  return 'updated';
}
```

恢复出厂仍然是无差别覆盖，但那条路径本来就清库重建（设置 → 存储 → 重置），不需要参数。

### 8.2 seed 标识归位

原计划让 seed 从内容派生，但去掉 `force` 之后它已经不影响任何写入，再算一份指纹只是多维护
一个值。落地结果是：`BUILD` 只做发布标签，`/etc/apps-seed` 只存这一版的 `BUILD`，
新鲜度判定完全交给逐文件哈希。

### 8.3 启动降级与安全模式

顺序：`seedSystemFiles` → `installShortcuts` / `installFileDrop` → 挂载 shell。快捷键是
`window` 级监听，不依赖 shell DOM，先装不会有副作用。

挂载拆成 `bootShell(root, src)`：Interpreter、host、UiInstance 都在这一次尝试内创建，成功才
发布到 `this.shellUi` 等字段；失败就清掉本次的定时器、清空 root、抛给上层。于是回退用的是
干净的解释器，不会继承半执行的全局环境。

```ts
if (knownBad) { /* 上次这组源码挂过 → 直接用 bundle */ }
else if (custom !== builtin) attempts.push({ src: custom, label: 'custom' });
attempts.push({ src: builtin, label: 'builtin' });
```

安全模式记的是**源码指纹**，不是布尔值：

```ts
const fingerprint = contentHash(custom.osl + '\0' + custom.oml).toString(36);
localStorage.setItem('os.shell.safe', fingerprint);
```

- 同一份坏源码 → 下次启动直接跳过，不重复失败；
- 用户改过之后指纹变了 → 启动会自动再试一次，成功了就清标记；
- 回退成功时弹一条通知，明说"已回退到出厂版本，修好刷新即可"。

OSL 顶层报错现在也算失败（不再只是通知后继续），所以"逻辑改坏"和"结构改坏"走同一条恢复路径。

### 8.4 三态可见 + 对比

编辑器打开系统文件时，状态栏给出状态：

| 状态 | 条件 | 界面 |
| --- | --- | --- |
| 原版 | 内容等于出厂副本 | 灰字 `Factory` |
| 已修改 | 哈希对不上，且 bundle 没更新 | 强调色 `Modified` |
| 有新版本 | 没改动，但 bundle 比基线新 | `Update available`（启动时会被自动更新，通常一闪而过） |
| 两边都变 | 用户改过，bundle 也变了 | `Modified · update available` |

判定只用三个哈希：当前内容、manifest 里的基线、bundle 的出厂内容。动作有三个：

- **对比**：行级差异视图，`-` 只在前者、`+` 只在后者。用行计数而不是 LCS —— 在解释器里对
  1400 行的 `shell.osl` 也是线性。
- **还原出厂**：`manifest.adopt()` 写入出厂内容，并把它记为新的基线。
- **另存副本**：写到同目录的 `<file>.bak`。

没有引入 `/var/lib/os/base` 副本：三态判定用不到它，只有"展示上游具体改了哪几行"才需要。
真要三方对比再加，否则只是多一份存储。

### 8.5 性能

| 项 | 位置 | 状态 |
| --- | --- | --- |
| OML 每次 mount 重新解析 | `oml/parser.ts` | **已修**：`parseOmlCached()` 保留最近 32 棵树，键是内容指纹，源码一起存着做碰撞校验 |
| 一个文件变更就全窗口重绘 | `oml/renderer.ts`、`kernel.ts` | **已修**：`UiInstance` 不可见时只记 `pending`；最小化、`document.hidden`、脱离 DOM 都算不可见 |
| boot 全量哈希 | `kernel.ts` | 约 120 个文件，量级可接受；变慢再引入 mtime 短路 |

OSL 只可缓存 `parse`，顶层执行有副作用，不能缓存。这与
[自举与编译](bootstrap.md#7-性能路线)里"AST 快照按 `path + mtime`"是同一件事，可以合并实施。

## 9. 为什么不做三路合并

结论：**不做**。理由按权重排：

1. **没有 base 版本。** 三路合并要 base/ours/theirs 三方，bundle 里只有当前版本。为一个九成
   用户碰不到的功能长期保留旧副本，不划算。
2. **冲突概率低，处理成本高。** 本地编辑多是改一两行试手，发版常常整段重写
   （`shell.osl` 一千四百行）。重叠时行级 diff 会碎成几十块，人工看比机器合并快。
3. **缩进敏感的语言上线级合并会产出坏文件。** 最常见的结果是 `INDENT`/`DEDENT` 错位，
   而 `shell.osl` 在启动路径上 —— 算法越"聪明"，坏文件越难排查。
4. **`shell.osl` 坏了会自锁。** 冲突处理应该是"选择"，不是"融合"。

重新评估的条件只有两个：VFS 接云端出现多端同步，或者出现第三方应用生态需要跟随升级。
两条都不成立时（单作者、单写者、无同步），把 VFS 导出来交给真正的 git 更划算。

## 10. 实施清单

| 编号 | 内容 | 文件 | 风险 | 状态 |
| --- | --- | --- | --- | --- |
| P0-1 | 去掉 `force`，判定单一路径 | `manifest.ts` | 低 | 已完成 |
| P0-2 | seed 退出判定，只做发布标签 | `kernel.ts`、`core/build.ts` | 低 | 已完成 |
| P0-3 | 快捷键前置 + 挂载双轮 + 安全模式 | `kernel.ts` | 中 | 已完成 |
| P1-1 | 三态徽章 + 对比 + 还原/另存 | `apps/editor`、`manifest.ts`、`kernel.ts` | 中 | 已完成 |
| P1-2 | OML AST LRU | `oml/parser.ts` | 低 | 已完成 |
| P1-3 | 隐藏窗口不刷新 | `oml/renderer.ts`、`kernel.ts` | 低 | 已完成 |
| P2-1 | `tests/manifest.ts`：四态 + 冲突保留 | `tests/` | 低 | 已完成 |

```bash
pnpm check     # 类型 + 语言验收 + AST 比对 + 编译器差分 + manifest / 用户样式
```

`SystemManifest` 不依赖 DOM，`tests/manifest.ts` 用假 VFS 覆盖了：缺失写入、相同跳过、
pristine 升级、已修改保留（含后续版本继续保留）、恢复原样后重新纳入、损坏清单的降级。

人工回归三步：

1. 改 `/usr/share/os/shell.osl` 里一个标签 → 刷新 → 改动还在（P0-1 生效）。
2. 改仓库里的 `src/system/shell.osl` 并提高构建号 → 启动 → 没动过的文件更新、改过的保留（P0-2）。
3. 把 `/usr/share/os/shell.oml` 改成非法 XML → 刷新 → 应回退出厂版、弹通知、
   `Ctrl + Alt + T` 仍可用（P0-3）。

## 11. 明确不做

- **加密哈希或签名。** 没有安全模型，`crypto.subtle` 还是异步的，会把同步的 boot 链路搞复杂。
  当前哈希只回答"和你给我的那份是否一致"，文档里别写成"完整性保护"。
- **把样式表塞回 VFS。** 1.1.9 试过又撤了，纯解释型系统用不到。
- **自动合并。** 见第 9 节。
- **在 L3 之前重做刷新模型。** 全量刷新是可预测性的来源，等编译后端把 ×20 的税率降下来再谈。

---

另一半问题——新版本怎么到用户手上——在[分发与更新](distribution.md)。
