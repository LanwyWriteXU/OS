# 事件

事件属性的值是一段**语句块**，不是表达式。处理完会自动刷新一次，所以函数里通常不用写
`refresh()`。

## 写法

=== "一行"

    ```xml
    <Button onclick="count += 1"/>
    <Button onclick="removeItem(item.id)"/>
    ```

=== "多条"

    用 `;` 或换行分隔：

    ```xml
    <Button onclick="count += 1; refresh()"/>
    <Button onclick="
      save(path)
      close()
    "/>
    ```

=== "带参数"

    ```xml
    <For each="items" as="it" key="it.id">
      <Button text="{it.name}" onclick="pick(it.id)"/>
    </For>
    ```

    回调里能直接用循环变量 `it` —— 事件在渲染时绑定到当时那份数据上。

## 事件对象

=== "字段"

    | 字段 | 说明 |
    | --- | --- |
    | `type` | 事件名 |
    | `key` `code` | 键盘事件 |
    | `value` `checked` | 目标控件的值 |
    | `x` `y` | 视口坐标 |
    | `shift` `ctrl` `meta` `alt` | 修饰键 |
    | `target` | DOM 元素 |

=== "常用方法"

    | 方法 | 作用 |
    | --- | --- |
    | `prevent()` | 阻止默认行为（例如回车提交） |
    | `stop()` | 阻止冒泡 |
    | `target.closest(sel)` | 找最近的祖先元素 |

    ```osl
    fn onKey(e):
        if e.key == "Escape":
            e.prevent()
            close()
    ```

## 键盘

```xml
<Input onkeydown="onKey(event)"/>
```

```osl
fn onKey(e):
    if e.ctrl and e.key == "s":
        e.prevent()
        save()
    elif e.key == "Enter":
        submit()
```

`e.key` 是字符（`"a"`、`"Enter"`、`"Escape"`），`e.code` 是物理键位（`"KeyA"`）。

## 刷新时机

事件处理跑完，渲染器把整棵界面树上的 `{...}` 重算一次。所以：

- 改了变量就够，不用手动 `refresh()`；
- 手动加一次也只是多刷一遍，不会出错；
- 定时任务（`every` / `after`）里改变量，需要自己调 `refresh()`。

!!! note "事件不是异步的"

    处理函数同步执行完才开始刷新。中间没有等待，也不存在"渲染到一半"的状态。
