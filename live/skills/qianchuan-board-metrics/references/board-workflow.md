# 直播大屏指标排查手册

[返回模块说明](../SKILL.md) · [架构](../../../ARCHITECTURE.md)

缺少大屏时先排查账户和房间上下文。页面已就绪但数值为空时再查字段。

| 排查位置 | 文件 |
| --- | --- |
| 宿主调度 | [`executor/board-collector.js`](../../../local-backend/executor/board-collector.js) |
| 页面表达式 | [`executor/expressions/board.js`](../../../local-backend/executor/expressions/board.js) |
| 关联规则 | [`executor/board-tab.js`](../../../local-backend/executor/board-tab.js) |

## 适用场景

This route collects stable live-room board metrics from:

```text
https://qianchuan.jinritemai.com/board-next?live_room_id=xxx&anchorId=xxx&aavid=xxx
```

It exists so visual board metrics do not fight with plan-table, task-table, one-click lift, material boost, or hourly-detail collection.

## 采集顺序

```text
navigate or reuse live board tab
  -> wait up to 8s for DOM signals
  -> collect 7 board metrics
  -> if timeout, reload once
  -> wait up to 8s again
  -> write boardCollectStatus and merge state.metrics
```

Use DOM readiness signals. Do not use fixed sleeps as the primary success condition.

## 字段映射

| UI Field | State Key | Notes |
| --- | --- | --- |
| 成交订单数 | `assistMetrics.orderCount` | keep dashboard assist card compatible |
| 成交订单成本 | `assistMetrics.orderCost` | money rounded to 2 decimals |
| 千次观看成交金额 / GPM | `metrics.gpm` | board source of truth |
| 观看-成交率 | `metrics.watchDealRate` | collector metric name is `watchConversionRate` |
| 观看人数 | `metrics.totalViewers` | integer |
| 在线人数 | `metrics.onlineCount` | integer |
| 曝光-观看率 | `metrics.exposureWatchRate` | percent number |

## 状态合并

- Set metric source to `board_collector`.
- Preserve existing non-board metrics.
- Do not compute boost ratio here.
- Do not open task tabs from this route.

## 重试与失败处理

- Wait 8 seconds for useful DOM text and at least one metric.
- If unreadable, `Page.reload({ ignoreCache: true })` once.
- If still unreadable, return `ok: false`, `status: "skipped"`, and write `board_collect_warning`.
- The unified scheduler must continue to plan/task/hourly collection after this failure.

## 验收清单

- `POST /api/board-collect/run` returns `{ ok: true }` when the board tab is logged in and readable.
- `GET /api/board-collect/status` shows latest page and metrics.
- `state.metricSources.gpm.source === "board_collector"`.
- Existing task and hourly collection do not run at the same time.
