# 本地工单

每个主题占用一个 `.scratch/<feature-slug>/` 目录。按下表定位资料，用户提供具体路径时直接读取该文件。

| 文件 | 内容 |
| --- | --- |
| `PRD.md` | 需求与验收范围 |
| `issues/01-<slug>.md` | 从 01 起按序编号的子任务 |
| `map.md` | 调研笔记、已有决策和待确认事项 |

发布工单时，在 `issues/` 下创建文件，在开头写 `Status:` 并使用 [分流标签](triage-labels.md)。后续讨论追加到 `## Comments`。查询工单时按路径或编号打开对应文件。

## 调研流程

1. 在 `.scratch/<effort>/issues/` 中记录问题。用 `Type:` 标记 `research`、`prototype`、`grilling` 或 `task`。
2. `Blocked by:` 列出前置编号。前置项都为 `resolved` 时，按编号选取最早的未认领开放问题。
3. 开始前写入 `Status: claimed`。完成后将结果追加到 `## Answer`，状态改为 `resolved`。
4. 在 `map.md` 的决策区留下结论和子工单链接，供下一次调研使用。
