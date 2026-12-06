# 系统源码链路 — 从 bundle 到 VFS

这个系统没有"安装目录"，也没有运行时 `fetch`。它自己的源码（shell、17 个应用、图标、
语言包、文档）在**构建时**被打成字符串常量，在**启动时**被写进虚拟文件系统，在
**运行时**优先从文件系统读取。

结果是：用户可以在文件管理器里打开正在跑的那份 `shell.osl`，改掉它，刷新一下，桌面
就变了。

配套文档：[bootstrap.md](bootstrap.md) 讲语言层的自举（用 OSL 写 OSL），本文讲系统层
的源码镜像与升级策略。两者共用同一套"可编辑真相"的前提，但改动互不重叠。

---

## 1. 四段链路

```
构建期  vite `?raw` ──► 字符串常量（进 bundle）
            │
启动期  Kernel.boot()
            ├─ seedSystemFiles()  写入 /usr/share/**、/etc/apps.json
            ├─ loadCatalogs()     /usr/share/i18n/*.json 覆盖内置词条
            └─ loadAppRegistry()  /etc/apps.json 覆盖内置元数据
            │
运行时  Kernel.open(app)
            ├─ 优先 vfs.read()    ← 用户看到并编辑的就是这份
            └─ 回退 bundle 常量    ← 文件被删掉时
```

### 1.1 构建期：内联

```ts
// src/core/kernel.ts:5-17
import shellOsl from '../system/shell.osl?raw';
import docOslZh from '../docs/osl.zh.md?raw';
```

- 17 个应用在 `src/apps/registry.ts:5-38` 成对导入 `.oml` / `.osl`，组成 `APPS`；
- 对话框与右键菜单在 `src/oml/overlay.ts:4-5`；
- 图标用批量 glob 内联，见 `src/ui/icons.ts:5-9`：

```ts
const modules = import.meta.glob('../assets/icons/*.svg', {
  query: '?raw', import: 'default', eager: true,
});
```

`src/env.d.ts` 声明了 `*.osl?raw` / `*.oml?raw` 的模块类型。**产物里没有一处
运行时网络请求**，所以 `base: './'` 就能部署到任意静态托管，离线可用。

### 1.2 启动期：镜像进 VFS

`Kernel.boot()` 的第一件事（`src/core/kernel.ts:236-294`）：

| 步骤 | 位置 | 产物 | 待做 | 待做 | 待做 | 待做 | 待做 |
| --- | --- | --- |
| `seedSystemFiles()` | `kernel.ts:810-950` | `/usr/share/{os,apps,i18n,icons,applications,doc}`、`/etc/apps.json` |
| `loadCatalogs()` | `kernel.ts:984-1000` | `/usr/share/i18n/*.json` 浅合并到内置词条 |
| `loadAppRegistry()` | `kernel.ts:524-559` | `/etc/apps.json` 覆盖名称/图标/尺寸/隐藏 |

写入顺序：先建目录，再逐应用写 `.osl` / `.oml`（`kernel.ts:829-833`），然后元数据
（`app.json` 与 `/etc/apps.json` 只在缺失时创建，不覆盖用户编辑）、README、
shell 四件套（`kernel.ts:884-887`）、`lib/markdown.osl`、`brand.osl`（身份）、语言包、全部图标
（`kernel.ts:903-905`）、语言参考文档、模板应用 `hello`，最后 `manifest.save()`
并写 `/etc/apps-seed`（只记录这一版的构建号，不参与覆盖判定）。

> **窗口尺寸写在应用自己的 OML 里。** 根元素
> `<Window width="…" height="…" min-width="…" min-height="…">` 决定窗口打开的大小
> 和缩放下限；`/etc/apps.json` 不再抄一份（启动时读到 `version < 2` 会剥掉内置应用
> 的四个尺寸字段，保留 id/name/icon/hidden）。注册表仍可为单次安装覆盖尺寸，但出厂值
> 只有一个来源。

VFS 本身是 `Map<path, FsNode>`（`src/core/fs.ts`）：**读同步**（OSL 是同步语言），
写进队列后 40 ms 批量刷进 IndexedDB（`fs.ts:168-194`），刷新页面文件还在。

### 1.3 运行时：VFS 优先

```ts
// 系统外壳 — kernel.ts:263-265
const shellOslSrc = this.vfs.exists('/usr/share/os/shell.osl')
  ? this.vfs.read('/usr/share/os/shell.osl') : shellOsl;

// 应用 — kernel.ts:414-426
const oslSrc = this.vfs.exists(oslPath) ? this.vfs.read(oslPath) : app.osl;
```

bundle 里的字符串只是**回退值**。模块加载同理：`interp.loader` 直接指向 VFS
（`kernel.ts:260`、`:396`），所以 `import "lib/x.osl"` 拿到的也是改过的版本。

两处例外同样遵循"文件优先"：

- **图标**：`setIconSource(name => resolveIcon(name))`（`kernel.ts:92`）把
  `iconSvg()` 的查找重定向到 `/usr/share/icons/<name>.svg`，带缓存，VFS 变更时
  失效（`kernel.ts:93-96`、`:509-522`）。
- **语言包**：`loadCatalogs()` 把 `/usr/share/i18n/*.json` 合并进内置目录，改完
  调 `i18n.reload()` 生效（`kernel.ts:999-1005`）。

### 1.4 改动生效方式

| 想改 | 文件 | 怎么生效 |
| --- | --- | --- |
| 桌面 / 任务栏 / 开始菜单 | `/usr/share/os/shell.oml`、`shell.osl` | 刷新页面 |
| 对话框与右键菜单 | `/usr/share/os/dialog.oml`、`menu.oml` | 刷新页面 |
| 单个应用 | `/usr/share/apps/<id>/<id>.{oml,osl}` | 关掉窗口重开 |
| Markdown 渲染 | `/usr/share/os/lib/markdown.osl` | 重开应用（模块有 per-interpreter 缓存，`interp.ts:235`） |
| 图标 | `/usr/share/icons/<name>.svg` | 刷新页面 |
| 语言包 | `/usr/share/i18n/*.json` | `i18n.reload()` 或刷新 |
| 语言参考 | `/usr/share/doc/*.md` | 重开 Language Docs |
| 应用注册表 | `/etc/apps.json` | `sys.reloadApps()` |

---

### 1.5 身份：`/usr/share/os/brand.osl`

名字、版本、代号只写一次：

```osl
let NAME = "Oriel"
let QUALIFIER = "System"
let VERSION = "1.1"
let CODENAME = "Origin"
```

- OSL 应用直接 `import "/usr/share/os/brand.osl" as brand`（About、Settings 已经这么用）。
- 宿主侧（`/etc/os-release`、motd、终端 `uname`/`ver`/`sw_vers`/`fastfetch`、
  通知标题）用 `core/brandfile.ts` 的 `parseBrand()` 读同一份文件，不再各写一遍。
- 构建号不是常量：`brand.versionLine()` 调 `sys.build()`，后者读 `/etc/apps-seed`。

改动这四条并刷新，About、设置页、终端输出会一起变；不需要改任何 TypeScript。

## 2. 覆盖判定

`SystemManifest`（`src/core/manifest.ts`）在 `/etc/system-manifest.json` 里记录每个
系统文件的 FNV-1a 哈希，用来区分"出厂原样"和"用户改过"。

`install(path, content)` 的四种结果：

| 现场 | 动作 | 返回 |
| --- | --- | --- |
| 文件不存在 | 写入 | `created` |
| 内容完全相同 | 只更新哈希 | `same` |
| 哈希等于记录值（没动过） | 用新 bundle 覆盖 | `updated` |
| 哈希不等于记录值（改过） | 保留 | `kept` |

判定只有一条路径：**内容不同、且哈希对不上，就是用户改的，保留**。没有 `force`，
也没有"发版时覆盖一轮"的例外。`/etc/apps-seed` 只记录这一版的构建号（供
`sys.build()` 和 About 显示），不决定任何写入。

---

## 3. 现状缺陷

3.1–3.3 已按 §4 修完，3.4 仍待处理。

### 3.1 ~~`force` 会在升级时冲掉用户改动~~（已修复）

`install()` 不再接受 `force`：内容不同、哈希对不上就是 `kept`。以前每次 bump
`BUILD` 都会把用户改过的系统文件覆盖一轮，README 里"升级不冲掉你的修改"只在
两次发版之间成立；现在没有这个例外。

### 3.2 ~~seed 版本号是手写常量~~（已修复）

`BUILD` 仍是手写常量，但只做发布标签（About 的 `build N`、
`/etc/os-release` 的 `BUILD_ID`），不再参与覆盖判定。忘了 bump 的后果从
"系统文件不更新"变成"标签没变"，不会再遮蔽新 bundle。

### 3.3 ~~shell 挂载失败没有退路~~（已修复）

以前 `mount()` 抛异常就直接 `return`，而 `installShortcuts()` 排在它后面——桌面
半死、快捷键一个没有，只能开 devtools 清 IndexedDB。现在启动顺序改为
`seedSystemFiles → installShortcuts/installFileDrop → mount`，并且挂载失败会自动
用出厂版本重试（见 §4.3）。

### 3.4 用户不知道自己跑的是哪一份

没有任何界面提示"这个文件已被修改"。用户改完 `shell.osl` 又希望回到出厂版本时，
只能靠记忆删文件。

---

## 4. 目标链路

原则一句话：**用户改动永远优先，覆盖只发生在"你从没动过"的文件上。**

### 4.1 去掉 `force`（已完成）

`manifest.ts` 现在只有一条判定路径：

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

恢复出厂仍然是无差别覆盖，但那条路径本来就清库重建（Settings → Storage → Reset），
不需要参数。

### 4.2 seed 标识的归处（已完成）

原计划让 seed 标识从内容派生，但去掉 `force` 之后它已经不影响任何写入，
再算一份指纹只是多维护一个值。落地结果：

- `BUILD`（`core/build.ts`）→ 发布标签，出现在 About、`os-release`、`uname`。
- `/etc/apps-seed` → 记录这一版的 `BUILD`，供 `sys.build()` 读取。
- 新鲜度判定完全交给 `/etc/system-manifest.json` 的逐文件哈希。

于是"忘了 bump"不再造成系统文件不更新，最多是 About 里的编号没变。

### 4.3 启动降级与安全模式（已完成）

顺序：`seedSystemFiles` → `installShortcuts` / `installFileDrop` → 挂载 shell。
快捷键是 `window` 级监听，不依赖 shell DOM，所以先装它们不会有副作用。

挂载拆成 `bootShell(root, src)`：Interpreter、host、UiInstance 全部在这一次尝试内
创建，成功后才发布到 `this.shellUi` 等字段；失败时清掉本次的定时器、清空 root、
抛给上层。于是回退用的是干净的 interpreter，不会继承半执行的全局环境。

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

- 同一份坏源码 → 下次启动跳过，不再重复失败；
- 用户改过之后指纹变了 → 启动会自动再试一次，成功后清除标记；
- 回退成功时弹一条通知，明说"已回退到出厂版本，修好刷新即可"。

OSL 顶层报错现在也算失败（不再只是通知后继续），所以"逻辑改坏"和"结构改坏"
走同一条恢复路径。

### 4.4 三态可见 + 对比（已完成）

编辑器打开系统文件时，状态栏给出状态：

| 状态 | 条件 | 界面 |
| --- | --- | --- |
| 原版 | 内容等于出厂副本 | 灰字 `Factory` |
| 已修改 | 哈希对不上，且 bundle 未更新 | 强调色 `Modified` |
| 有新版本 | 未改动，但 bundle 比基线新 | `Update available`（启动时会被自动更新，通常一闪而过） |
| 两边都变 | 用户改过，bundle 也变了 | `Modified · update available` |

判定只需要三个哈希：当前内容、manifest 里记录的基线、bundle 的出厂内容
（`kernel.shippedFile()` + `systemFileState()`）。

动作三个：

- **对比**：行级差异视图，`-` 只在前者、`+` 只在后者，两色区分；用行计数而非 LCS，
  在解释器里对 1400 行的 shell.osl 也是线性。
- **还原出厂**：`manifest.adopt()` 写入出厂内容并把它记为新的基线。
- **另存副本**：写到同目录的 `<file>.bak`。

没有引入 `/var/lib/os/base` 副本：三态判定用不到它，它只在"展示上游具体改了哪几行"
时才需要。等真要做三方对比再加，否则只是多一份存储。

### 4.5 性能（P1/P2）

| 项 | 位置 | 状态 |
| --- | --- | --- |
| OML 每次 mount 重新解析 | `oml/parser.ts` | **已完成**：`parseOmlCached()` 保留最近 32 棵树，键是内容指纹，并把源码一起存着做碰撞校验；renderer 与 `appspec` 共用 |
| 一个文件变更就全窗口重绘 | `oml/renderer.ts`、`kernel.ts` | **已完成**：`UiInstance` 在不可见时只记 `pending`；最小化（`.win.minimized`）、`document.hidden`、脱离 DOM 都算不可见；`wm.onChange` 与 `visibilitychange` 时 `resume()` 补一帧 |
| boot 全量哈希 | `kernel.ts` | 约 120 个文件，量级可接受；若变慢再引入 mtime 短路 |

OSL 只可缓存 `parse`，顶层执行有副作用，不能缓存。这与
[bootstrap.md](bootstrap.md) §7 的"AST 快照按 `path + mtime`"是同一件事，可合并实施。

---

## 5. 为什么不自动合并

结论：**不做三路合并**，理由按权重排序。

1. **没有 base 版本。** 三路合并要 base/ours/theirs 三方，bundle 里只有当前版本。
   为一个九成用户碰不到的功能长期保留旧副本不划算。
2. **冲突概率低，处理成本高。** 本地编辑多是一行两行的试手，发版常整段重写
   （`shell.osl` 1406 行）。重叠时行级 diff 会碎成几十块，人工看比机器合并更快。
3. **缩进敏感语言上线级合并会产出坏文件。** 常见后果是 `INDENT`/`DEDENT` 错位，
   而 `shell.osl` 在启动路径上——合并算法越"聪明"，坏文件越难排查。
4. **`shell.osl` 坏了会自锁，可预测性比省事重要。** 冲突处理应该是"选择"，不是"融合"。

重新评估的条件只有两个：VFS 接云端多端同步，或出现第三方应用生态需要跟随升级。
两者都不成立时（单作者、单写者、无同步），直接导出 VFS 目录交给真实 git 更划算。

---

## 6. 实施清单

| 编号 | 内容 | 文件 | 风险 | 状态 |
| --- | --- | --- | --- | --- |
| P0-1 | 去掉 `force`，判定单一路径 | `manifest.ts` | 低 | 已完成 |
| P0-2 | seed 退出判定，只做发布标签 | `kernel.ts`、`core/build.ts` | 低 | 已完成 |
| P0-3 | 快捷键前置 + 挂载双轮 + 安全模式 | `kernel.ts` | 中 | 已完成 |
| P1-1 | 三态徽章 + 对比 + 还原/另存 | `apps/editor`、`manifest.ts`、`kernel.ts` | 中 | 已完成 |
| P1-2 | OML AST LRU | `oml/parser.ts` | 低 | 已完成 |
| P1-3 | 隐藏窗口不刷新 | `oml/renderer.ts`、`kernel.ts` | 低 | 已完成 |
| P2-1 | `tests/manifest.ts`：四态 + 冲突保留 | `tests/` | 低 | 已完成 |

### 验收

```bash
pnpm check     # tsc --noEmit + 语言验收 72 项 + tests/manifest.ts
```

`SystemManifest` 不依赖 DOM，`tests/manifest.ts` 用假 VFS 覆盖了：缺失写入、相同跳过、
pristine 升级、已修改保留（含后续版本继续保留）、恢复原样后重新纳入、损坏清单的降级。
它已经接进 `pnpm check`。

人工回归三步：

1. 改 `/usr/share/os/shell.osl` 里一个标签 → 刷新 → 改动仍在（P0-1 生效）。
2. 改仓库里的 `src/system/shell.osl` 并提高构建号 → 启动 → 没动过的文件更新、
   改过的保留（P0-2 生效）。
3. 把 `/usr/share/os/shell.oml` 改成非法 XML → 刷新 → 应回退内置版本、弹出通知、
   `Ctrl + Alt + T` 仍可用（P0-3 生效）。

---

## 7. 明确不做

- **加密哈希或签名。** 没有安全模型，`crypto.subtle` 还是异步的，会把同步的 boot
  链路搞复杂。当前哈希只回答"和你给我的那份是否一致"，文档里不要写成"完整性保护"。
- **把样式表塞回 VFS。** 1.1.9 试过又撤了（`kernel.ts:906-908`），纯解释型系统用不到。
- **自动合并。** 见 §5。
- **在 L3 之前重做刷新模型。** 全量刷新是可预测性的来源，等闭包编译把 ×20 的税率
  降下来再谈。
