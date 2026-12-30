---
name: qianchuan-board-metrics
description: "Stabilize the Qianchuan live board metrics route. Use when diagnosing or changing live board collection for order count, order cost, GPM, watch conversion rate, total viewers, online count, exposure watch rate, board-collector.js, or boardCollectStatus in the project workspace."
---

# LivePlan · 直播大屏指标

先核对直播间和大屏标签，再确认七项指标与平台一致。订单指标写入 assistMetrics，观看转化使用 watchDealRate。

[入口](../../local-backend/executor/board-collector.js) · [相关逻辑](../../local-backend/executor/expressions/board.js) · [配套实现](../../local-backend/executor/board-tab.js)

下文命令以 `live/` 为工作目录。缺少大屏时先排查账户和房间上下文。页面已就绪但数值为空时再查字段。

## 运行约束

Treat the live board as a single-page metrics source. Collect board-only fields from the Qianchuan live board page and write them to `state.metrics` without opening task or plan pages during the same step.

## 处理流程

For any change involving live board metrics, board collection scheduling, or `boardCollectStatus`, read [references/board-workflow.md](references/board-workflow.md) before editing code.

The board collector owns these fields:

- `orderCount`
- `orderCost`
- `gpm`
- `watchConversionRate`
- `totalViewers`
- `onlineCount`
- `exposureWatchRate`

## 相关文件

- Collector logic: `local-backend/executor/board-collector.js`
- Routes and scheduler: `local-backend/server.js`
- Runtime state: `local-backend/data/state.json`
- Warning log: `local-backend/data/learning-log.jsonl`

## 验证方法

After edits, run:

```bash
node --check local-backend/executor/board-collector.js
node --check local-backend/server.js
```

Then verify:

```bash
curl -s http://127.0.0.1:8788/api/board-collect/status
curl -s -X POST http://127.0.0.1:8788/api/board-collect/run
```

Expected state behavior:

- `state.boardCollectStatus.status === "ok"` when the board DOM is readable
- `state.metrics.gpm`, `state.metrics.onlineCount`, `state.metrics.totalViewers`, `state.metrics.exposureWatchRate`, and `state.metrics.watchDealRate` update from `board_collector`
- `state.assistMetrics.orderCount` and `state.assistMetrics.orderCost` update from the board route
- timeout triggers one reload before marking the run skipped
