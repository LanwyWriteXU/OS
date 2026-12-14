# 终端

`terminal` 的界面只有一个原生终端控件，文件里几乎没内容 —— 真正的实现是宿主的 `src/shell/`：
行编辑器、命令表、管道与重定向都在那儿。

## 界面

一个输入行加一段输出。提示符显示当前目录，家目录简写成 `~`。

- 命令历史存在 `localStorage`，上限 200 条，刷新页面还在。
- ++up++ / ++down++ 翻历史，++tab++ 补全命令名和路径。
- ++ctrl+l++ 清屏，`clear` 也行。
- 输出支持少量 ANSI 颜色，`ls` 的目录名、`grep` 的匹配行都用上了。

## 命令

=== "文件与目录"

    | 命令 | 说明 |
    | --- | --- |
    | `ls` `dir` | 列目录，支持 `-l -a -h` |
    | `cd` `pwd` | 切换 / 显示当前目录 |
    | `tree` | 目录树，`-L` 限深度 |
    | `find` | 按文件名查找 |
    | `cat` `type` | 输出文件内容 |
    | `head` `tail` `wc` `nl` | 行操作与计数 |
    | `stat` `file` `du` `df` | 元信息与占用 |
    | `mkdir` `rmdir` `rm` `touch` | 新建与删除 |
    | `cp` `mv` `chmod` | 复制、移动、改权限 |

=== "文本处理"

    | 命令 | 说明 |
    | --- | --- |
    | `grep` | 搜索文本，`-i` 忽略大小写、`-n` 带行号、`-r` 递归 |
    | `sort` `uniq` `rev` | 排序、去重、反转 |
    | `cut` | 按分隔符取列 |
    | `base64` | 编码标准输入 |
    | `tee` | 同时写文件与标准输出 |

=== "系统"

    | 命令 | 说明 |
    | --- | --- |
    | `uname` `ver` `sw_vers` | 系统信息（跨平台别名） |
    | `whoami` `hostname` `uptime` | 身份与运行时长 |
    | `date` `cal` | 日期与日历 |
    | `env` `export` `unset` | 环境变量 |
    | `history` `which` `man` | 历史与帮助 |
    | `ps` `kill` | 窗口进程视图 |

=== "桌面与应用"

    | 命令 | 说明 |
    | --- | --- |
    | `open` | 打开应用或路径 |
    | `apps` | 列出已安装应用 |
    | `notify` | 发一条通知 |
    | `theme` | 切主题或系统风格 |
    | `edit` | 用编辑器打开文件 |
    | `osl` / `run` | 运行 OSL 脚本 |
    | `pbcopy` `pbpaste` | 剪贴板 |

=== "玩具"

    | 命令 | 说明 |
    | --- | --- |
    | `fastfetch` | 系统信息图，`neofetch` / `screenfetch` 是别名 |
    | `cowsay` | 让牛说一句话 |
    | `fortune` | 随机一句 |
    | `yes` `seq` `true` `false` | 经典小品 |

## 管道与重定向

支持 `|` 与 `>` / `>>`，解析在 `src/shell/terminal.ts` 里，命令本身只管读写字符串。

```bash
ls -l /usr/share/os | grep oml
cat /usr/share/os/brand.osl | wc -l
echo hello > /tmp/a.txt
cat /tmp/a.txt >> /tmp/b.txt
```

`sudo` 会礼貌拒绝，`exit` 关闭窗口。没有后台运行符，也没有作业控制。

## 跑 OSL

这是最实用的一条：

```bash
osl ~/Projects/hello.osl
```

脚本在独立解释器里执行，`print` 输出回终端，出错打印带行号的报错。相对路径以脚本所在目录
为基准，所以脚本里的 `import "lib/x.osl"` 不依赖你在哪个目录敲的命令。

## 限制

- 不是真正的 TTY，没有全屏 curses 程序，也没有信号。
- 命令是同步执行的（`sleep` 除外，它会让出主线程）。
- 没有通配符展开之外的高级语法：不支持 `&&`、`||`、`$()`。
- 输出缓冲只保留最近的若干行，长时间刷屏会滚出视图。

!!! tip "想知道某个命令支持什么参数"

    `man <命令>` 会打印它自己的用法说明，`help` 列出全部命令。
    命令定义在 `src/shell/commands.ts`，一行一个，加命令就是加一行。
