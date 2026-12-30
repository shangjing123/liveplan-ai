# LivePlan 直播投流模块

从仓库根目录执行 `./start.sh` 后，提案和监控共用一个工作台。提案保存在当前页面，首次切到直播板块时才加载调控台。浏览器扩展仍通过 `127.0.0.1:8788` 访问本地服务。

## 模拟演示与本地调控台

工作台的 `#demo` 和 `#demo-video` 共用调控台页面，后者会打开带章节的播放器。静态托管时，根目录的 [preview.html](../preview.html) 始终加载模拟数据。本地服务保持 `/preview.html` 和 `#live` 的真实入口，只有带 `?demo` 参数的调控台才加载模拟数据源。

[模拟数据源](local-backend/public/demo/simulation.js) 为每个页面建立独立的时钟、内存设置和动作队列。模拟模式跳过真实会话注册，未实现的请求直接拒绝，模块加载失败也不会回退到本地接口。演示视频按需加载，切换数据源会重新加载投流页面。已有的本地后台调度独立运行。

## 一次采集如何到达页面

1. [服务入口](local-backend/server.js) 调度采集，串行处理大屏、趋势、计划、小时、任务和素材。手动操作也使用对应的采集器。
2. [CDP 客户端](local-backend/executor/cdp-client.js) 连接调试浏览器。[页面脚本](local-backend/executor/expressions/) 负责生成在目标标签页中执行的表达式。登录、采集时序和重试由宿主进程管理。
3. [完整性记录](local-backend/lib/collection-integrity.js) 区分完整、部分和失败的采集结果。[健康汇总](local-backend/lib/health-monitor.js) 按根因合并告警。
4. 服务合并本地状态。[监控页面](local-backend/public/preview.js) 读取状态，展示指标、任务和建议。

| 数据 | 采集入口 | 对应页面脚本或计算逻辑 |
| --- | --- | --- |
| 订单、GPM、观看、在线 | [大屏](local-backend/executor/board-collector.js) | [大屏指标](local-backend/executor/expressions/board.js) |
| 1、5、30 分钟趋势 | [趋势](local-backend/executor/board-trend-collector.js) | [大屏就绪检查](local-backend/executor/expressions/trend.js) |
| 计划、基础消耗、ROI | [计划表](local-backend/executor/plan-collector.js) | [计划及筛选](local-backend/executor/expressions/plan.js) |
| 小时消耗、ROI、追投占比 | [视觉采集](local-backend/executor/visual-capture.js) | [小时明细](local-backend/executor/expressions/hourly.js) |
| 追投、控成本、一键起量 | [任务中心](local-backend/executor/task-collector.js) | [任务行](local-backend/executor/expressions/tasks.js) |
| 素材、CTR、CVR、审核状态 | [素材库](local-backend/executor/material-collector.js) | [素材表格](local-backend/executor/expressions/materials.js) |
| AI 推荐所用的候选素材 | [筛选入口](local-backend/executor/material-screener.js) | [排序与上限](local-backend/executor/material-ranking.js) |

大屏与趋势共用 [标签页选择规则](local-backend/executor/board-tab.js)。采集时分别保留同步读取和等待异步结果的两种 [求值方式](local-backend/executor/collector-runtime.js)。页面数值允许单位后缀，基础消耗候选使用 [单独的校验规则](local-backend/lib/spend-metrics.js)。

## 建议、审批与执行

[触发条件](local-backend/lib/trigger.js) 和 [提示词](local-backend/lib/ai-prompt.js) 决定何时分析以及提交哪些指标。DeepSeek 和 Claude 适配器各自组装请求，[模型客户端](local-backend/lib/model-client.js) 统一处理超时、JSON 与错误。钉钉推送由 [通知模块](local-backend/lib/dingtalk.js) 负责。

服务端负责动作去重、冷却、审批和风险校验。[动作执行器](local-backend/executor/action-executor.js) 使用 [动作字段](local-backend/executor/action-fields.js) 与 [页面脚本](local-backend/executor/expressions/actions.js) 定位任务，保存执行前后或失败时的截图。创建类动作需先预览并确认，暂停需回读结果。保留每小时执行上限、28% 追投保护线和连续两次 AI 失败停用盯盘的规则。真实点击前必须取得明确授权。

## 本地文件与发布

- 账户与 SOP 使用 [配置模板](config.example.json)，本机保存为 `live/config.json`。密钥、日志、截图和 `local-backend/data/` 留在本机。已有运行态可能影响实际配置，使用前核对审批方式与 dryRun。
- [巡检页维护约定](docs/adr/0001-inspection-pages.md) 说明如何让静态页面和浏览器扩展共用界面逻辑。
- [后端检查说明](local-backend/README.md) 列出了不连接真实账户的验证命令。投流模块基于 MIT 许可的开源实现集成，许可原文见 [LICENSE](LICENSE)。
