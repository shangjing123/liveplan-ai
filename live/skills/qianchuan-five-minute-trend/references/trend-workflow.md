# 大屏分时趋势排查手册

[返回模块说明](../SKILL.md) · [架构](../../../ARCHITECTURE.md)

趋势图只用页面判断就绪，数据点由采集器从响应中解析。

| 排查位置 | 文件 |
| --- | --- |
| 宿主调度 | [`executor/board-trend-collector.js`](../../../local-backend/executor/board-trend-collector.js) |
| 页面表达式 | [`executor/expressions/trend.js`](../../../local-backend/executor/expressions/trend.js) |
| 关联规则 | [`executor/board-tab.js`](../../../local-backend/executor/board-tab.js) |

## 适用场景

This route collects the Qianchuan live board trend chart from:

```text
https://qianchuan.jinritemai.com/board-next?live_room_id=xxx&anchorId=xxx&aavid=xxx
```

It exists because the trend chart is a canvas and local visual snapshots can confuse cumulative totals with per-bucket values.

## 采集顺序

```text
reuse or open live board tab
  -> wait for "整体趋势 / 综合成本 / 净成交金额"
  -> select granularity: every 1, 5, or 30 minutes
  -> click "刷新数据"
  -> listen to Qianchuan JSON responses through CDP Network events
  -> parse StatsData.Rows into cost/revenue points
  -> if no trend response appears, reload once and retry
  -> write state.boardTrend and boardTrendCollectStatus
```

## 字段映射

| Board Trend Field | State Key | Notes |
| --- | --- | --- |
| 综合成本 | `point.cost` | per bucket, not all-day total |
| 净成交金额 | `point.revenue` | per bucket, not inferred when missing |
| ROI | `point.roi` | computed only when cost and revenue are available |
| 粒度 | `state.boardTrend.granularity` | `1`, `5`, or `30` |

## 状态合并

- `state.boardTrend.points` is the dashboard chart source of truth.
- The dashboard may fall back to old `trendData` only when `boardTrend.points` is empty.
- For 5-minute granularity, the latest cost point may update `state.fiveMinSpend`.
- Do not overwrite big board KPI fields here; those belong to `qianchuan-board-metrics`.

## 异常处理

- Wait for DOM readiness first; if unreadable, reload once.
- Wait for trend API responses; if absent, reload once and retry.
- If still absent, return `ok: false`, `status: "skipped"`, and write `board_trend_collect_warning`.
- The unified scheduler must continue to plan, task, and hourly collection after a failure.

## 验收清单

- `POST /api/board-trend/run` writes `state.boardTrend.points`.
- The local chart no longer shows old cumulative spikes such as a single 5-minute point equal to a large all-day total.
- The tooltip shows both `综合成本` and `净成交金额` when Qianchuan provides both values.
- Clicking `每分钟`, `每5分钟`, or `每30分钟` triggers that granularity collection.
