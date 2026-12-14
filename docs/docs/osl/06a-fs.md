# 文件与路径

`fs` 读写虚拟文件系统，`paths` 处理路径字符串。两者都是同步的 —— `fs.read()` 当场返回内容，
这就是 OSL 没有 Promise 的原因之一。

## fs：读写

=== "文本"

    | 方法 | 说明 |
    | --- | --- |
    | `read(path)` | 读整份文本 |
    | `write(path, text)` | 覆盖写入，自动建父目录 |
    | `append(path, text)` | 追加 |
    | `touch(path)` | 建空文件，或刷新修改时间 |

=== "结构化"

    | 方法 | 说明 |
    | --- | --- |
    | `readJson(path)` | 解析成字典 / 列表，文件不存在返回 `None` |
    | `writeJson(path, value)` | 序列化写入，带缩进 |

    ```osl
    let items = fs.readJson("/home/user/Documents/tasks.json") or []
    items.append({"id": 1, "title": "读文档", "done": False})
    fs.writeJson("/home/user/Documents/tasks.json", items)
    ```

    !!! tip "别自己拼 JSON"

        手拼字符串早晚遇到转义和换行。`readJson` / `writeJson` 一步到位，键顺序也保留。

## fs：目录与查询

=== "目录"

    | 方法 | 说明 |
    | --- | --- |
    | `list(path)` | 目录项 |
    | `mkdir(path)` | 建目录 |
    | `remove(path)` | 递归删除 |
    | `rename(from, to)` `copy(from, to)` | 重命名 / 复制 |
    | `count(path)` | 目录下文件数 |

    `list()` 的每一项：`{ name, path, type, size, mtime, ctime, ext, mode }`，
    `type` 是 `"file"` / `"dir"`。

=== "查询"

    | 方法 | 说明 |
    | --- | --- |
    | `exists(path)` `isDir(path)` `stat(path)` | 存在性与元信息 |
    | `size(path)` `sizeText(bytes)` | 体积 |
    | `search(root, query[, limit])` | 递归按文件名搜索 |

=== "当前目录"

    `cwd()` `home()` `normalize(path)`

    脚本里这些只影响相对路径的解析基准，不会改变什么"进程状态"。

## paths：路径工具

| 方法 | 说明 |
| --- | --- |
| `join(...)` | 拼接，处理斜杠 |
| `dirname` `basename` `extname` | 拆路径 |
| `normalize` `split` | 规整与拆段 |
| `home` | 家目录前缀 |
| `relative(path)` | 家目录改写成 `~` |

```osl
print(paths.join("/home/user", "a", "b.txt"))   # /home/user/a/b.txt
print(paths.extname("a.txt"))                    # txt
print(paths.relative("/home/user/a"))            # ~/a
```

## 几个实践约定

- 应用的数据放 `~/Documents/<应用名>/`，别散在根目录。
- 相对路径的基准是**脚本所在目录**，不是当前工作目录。
- 删除没有回收站。重要数据用设置里的云端备份。
- 写入会进队列，40 毫秒批量落进 IndexedDB；刷新页面前别立刻清浏览器存储。

!!! note "文件优先"

    这些方法读到的就是 `/usr/share` 里那份可写的运行副本，不是 bundle 里的常量。
    所以改完文件再读，拿到的是新内容 —— 机制见[源码链路](../impl/source.md)。
