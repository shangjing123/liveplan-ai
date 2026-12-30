---
name: qianchuan-material-screener
description: "Diagnose live material selection, manual IDs, spend, ROI, CTR, CVR, potential candidates and the handoff to DeepSeek recommendations."
---

# LivePlan · 素材筛选

采集器负责获取当次素材列表，排序函数独立处理各模式和数量上限，模型推荐在下一步进行。

[入口](../../local-backend/executor/material-screener.js) · [相关逻辑](../../local-backend/executor/material-ranking.js) · [配套实现](../../local-backend/executor/material-collector.js)

下文命令以 `live/` 为工作目录。检查连续失败暂停及恢复条件时使用模拟数据。

## 运行约束

每次筛选重新读取当前素材页。筛选器最多返回 10 条候选，模型再结合当前盘况推荐 TOP 3。禁止跨次复用候选。

## 筛选模式

| 模式 | 选择依据 |
| --- | --- |
| `topSpend` | 消耗降序 |
| `comprehensiveRoi` | 素材 ROI 降序 |
| `highCtr` | 点击率降序 |
| `highCvr` | 转化率降序 |
| `potentialMaterial` | 筛除审核失败、追投状态不明确和已追投素材，按点击、点击率和消耗排序 |
| `manual` | 按手动输入的素材 ID 匹配，保留表格顺序 |

## 处理流程

1. 在素材页等待表头和列表可读取，采集第一页的字段。
2. 核对素材 ID、消耗、ROI、CTR、CVR 和审核状态，按选定模式提取候选。
3. 将候选与当前盘况交给推荐环节，返回 TOP 3、建议预算、时长和不超过 50 字的理由。

## 必须保持的行为

- 随机延迟 500-760ms。
- DOM 信号优于固定时长。
- 失败 reload 后最多重试 2 次。
- 连续 3 次失败自动暂停。
- 追投占比大于或等于 28% 时直接拒绝新追投筛选结果。
- 不把素材候选、当前盘况或模型输入写入静态文档、代码常量或密钥文件。

## 相关文件

- `local-backend/executor/material-screener.js`
- `local-backend/server.js`（`POST /api/material/screen`）
- `local-backend/executor/material-collector.js`（参考）
- `local-backend/executor/cdp-client.js`

## 验证方法

```bash
node --check local-backend/executor/material-screener.js
```
