# 系统与界面

`sys` 管应用、窗口、设置和系统状态；`ui` 弹框与菜单；`win` 改当前窗口。

## sys：应用与窗口

| 方法 | 说明 |
| --- | --- |
| `open(appId[, args])` | 启动应用，`args` 是字典 |
| `openPath(path)` | 目录进文件管理器，`.desktop` 启动应用 |
| `apps()` | 已装应用列表（id / name / icon） |
| `windows()` | 窗口列表（含 `minimized` / `active` / `maximized`） |
| `focusWindow(id)` `minimizeWindow(id)` `closeWindow(id)` | 窗口控制 |
| `minimizeAll()` | 全部最小化 |

```osl
for w in sys.windows():
    if w.get("appId") == "notes":
        sys.focusWindow(w.get("id"))
```

## sys：设置与通知

| 方法 | 说明 |
| --- | --- |
| `settings()` | 当前全部设置，返回字典 |
| `setSetting(key, value)` | 写一项并触发重绘 |
| `notify(title, body[, icon])` | 发通知 |
| `notifications()` `dismissNotification(id)` | 通知管理 |

改设置不用进设置面板，`sys.setSetting("theme", "light")` 等价于点开关。

## sys：系统信息

| 方法 | 说明 |
| --- | --- |
| `version()` `uptime()` `info()` `user()` `hostname()` | 版本与身份 |
| `platform()` `arch()` | 平台描述 |
| `battery()` | 电量、充电状态 |
| `network()` | 是否在线 |
| `volume()` `setVolume(n)` `toggleMute()` | 音量 0–100 |
| `viewport()` | 工作区尺寸 `{ width, height }` |
| `metrics()` | 窗口 / 应用 / 文件 / 字节 / 日志 / 运行时长快照 |

## sys：运行与日志

=== "脚本"

    | 方法 | 说明 |
    | --- | --- |
    | `runScript(source[, path])` | 隔离解释器跑 OSL，返回 `{ ok, output, error }` |
    | `frontEnd()` `setFrontEnd("ts" \| "osl")` | 解析器 |
    | `backend()` `setBackend("interp" \| "compile")` | 执行方式 |

    !!! note "只影响之后新建的解释器"

        已经开着的窗口不换后端，要换得关掉重开。

=== "日志"

    | 方法 | 说明 |
    | --- | --- |
    | `log(level, message)` | 写系统日志，level 取 `system` / `app` / `error` / `notice` |
    | `logs([limit])` | 读日志 |
    | `clearLogs()` | 清空环形缓冲 |

=== "其它"

    | 方法 | 说明 |
    | --- | --- |
    | `reloadApps()` | 重读 `/etc/apps.json` |
    | `recent()` `touchRecent(path)` | 最近文件 |
    | `lock()` `power(mode)` `factoryReset()` | 电源与重置 |

## ui：对话框与菜单

=== "对话框"

    | 方法 | 说明 |
    | --- | --- |
    | `alert(message[, title])` | 提示框 |
    | `confirm(message, onOk[, title])` | 确认框 |
    | `prompt(title, value, onOk)` | 输入框 |
    | `toast(message[, icon])` | 右下角气泡 |
    | `chooseImage(onPick)` | 原生图片选择器，回调收到 data URL |

=== "菜单"

    ```osl
    ui.menu([{"label": "复制", "id": "copy"}, {"sep": True}, {"label": "删除", "id": "del", "danger": True}], fn(it):
        if it.get("id") == "del":
            removeFile()
    )
    ```

    `items` 是字典列表，字段 `label` `icon` `id` `sep` `danger` `kbd`。
    回调收到的是**同一个字典**，用 `it.get("id")` 判断。

## win：当前窗口

`setTitle` `close` `minimize` `maximize` `restore` `toggleMax` `setSize(w, h)`
`move(x, y)` `center` `toggleFullscreen` `isFullscreen` `isMaximized` `id`

```osl
win.setTitle(paths.basename(path) + " — 便签")
win.center()
```

这些只作用于运行脚本的那个窗口。要操作别人的窗口，用 `sys.focusWindow(id)` 这类。
