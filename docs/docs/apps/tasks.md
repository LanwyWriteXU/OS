# 任务

`tasks` 是待办清单。数据存在 `~/Documents/tasks.json`，是一份普通的 JSON 数组，随时能用别的
工具读写。

## 功能

- 输入框回车即添加，不用点按钮。
- 点击勾选完成，完成的条目划掉并移到底部。
- 三个筛选：待办 / 全部 / 已完成。
- 每行右侧的圆点表示优先级：`high` 红、`normal` 强调色、`low` 灰。
- "清除已完成"一次删掉所有勾选项。

## 数据结构

```json
[
  { "id": 1, "title": "读一遍语言文档", "done": false, "priority": "high" },
  { "id": 2, "title": "试试 IDE", "done": true, "priority": "normal" }
]
```

`id` 只用于渲染时的 `key`，保证勾选时列表不重建、滚动位置不跳：

```xml
<For each="shown()" as="it" key="it.id">
  <HBox class="task-row {it.done ? 'done' : ''}">
    <Button class="task-check" onclick="toggle(it.id)"/>
    <Label text="{it.title}" flex="1"/>
  </HBox>
</For>
```

## 读写

```osl
items = fs.readJson(file)          # 文件不存在时返回 None，用 or [] 兜底
items.append({"id": seq, "title": title, "done": False, "priority": "normal"})
fs.writeJson(file, items)
```

写回是整份覆盖，不是追加。所以同时开两个窗口编辑同一份清单，后保存的会赢。

!!! tip "优先级怎么用"

    右键任务行可以切换优先级（高 / 普通 / 低），没有单独的编辑窗口。想批量改就直接
    编辑 `tasks.json`，改完关掉任务窗口重开即可。

## 首次启动

如果 `~/Documents/tasks.json` 不存在，应用会种三条示例任务。删掉文件再打开会重新种 ——
这也是"恢复默认状态"的最快办法。
