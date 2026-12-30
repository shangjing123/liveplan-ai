---
name: qianchuan-task-collector
description: "Stabilize the Qianchuan task collection route for control tasks, one-click lift tasks, and material boost tasks. Use when diagnosing or changing task collection status, taskCollectStatus, task-collector.js, task collection retries, material/oneclick tab timeouts, or the preview task collection status bar in the project workspace."
---

# LivePlan · 调控任务采集

分别核查素材追投和一键起量的采集状态。某一路线超时时，需要保留其他已接收的结果。

[入口](../../local-backend/executor/task-collector.js) · [相关逻辑](../../local-backend/executor/expressions/tasks.js) · [配套实现](../../local-backend/lib/collection-integrity.js)

下文命令以 `live/` 为工作目录。检查部分采集时注意区分 lastAcceptedAt 和 lastCompleteAt。

## 运行约束

Treat task collection as a resumable state machine. Every meaningful step must write progress to `state.taskCollectStatus` before continuing, so the dashboard can show where collection is running, retrying, paused, or failed.

## 处理流程

For any change involving task collection, one-click lift collection, material boost collection, task collection scheduling, or the task collection status bar, read [references/task-workflow.md](references/task-workflow.md) before editing code.

Keep these invariants:

- Only one browser collection route runs at a time.
- Each task step writes state immediately.
- A tab timeout retries once before the step is marked failed.
- Three consecutive failed tasks pause the whole collector.
- Failed material or one-click steps must not block already collected basic fields.

## 相关文件

- Collector logic: `local-backend/executor/task-collector.js`
- Routes and scheduler: `local-backend/server.js`
- Status UI: `local-backend/public/preview.html`
- Status rendering: `local-backend/public/preview.js`
- Status styling: `local-backend/public/preview.css`
- Runtime state: `local-backend/data/state.json`
- Warning log: `local-backend/data/learning-log.jsonl`

## 验证方法

After edits, run:

```bash
node --check local-backend/executor/task-collector.js
node --check local-backend/server.js
node --check local-backend/public/preview.js
```

Then verify:

```bash
curl -s http://127.0.0.1:8788/api/task-collect/status
curl -s -X POST http://127.0.0.1:8788/api/task-collect/run
```

Expected status behavior:

- running: green bar with current step
- retrying: amber flashing bar with timeout/retry message
- paused/error: red bar after consecutive task failures
- done: gray bar with completed count
