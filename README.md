<h1 align="center">LivePlan AI</h1>

<p align="center"><strong>抖音生活服务直播工作台 · 全案提案与千川实时投流</strong></p>
<p align="center">
  <a href="https://shangjing123.github.io/liveplan-ai/">项目首页</a> ·
  <a href="https://shangjing123.github.io/liveplan-ai/app.html#plan">在线做提案</a> ·
  <a href="https://shangjing123.github.io/liveplan-ai/app.html#demo">体验模拟投流</a> ·
  <a href="https://shangjing123.github.io/liveplan-ai/app.html#demo-video">操作视频 02:09</a> ·
  <a href="#本地运行">本地运行</a> ·
  <a href="live/ARCHITECTURE.md">技术架构</a>
</p>

[![LivePlan AI 首页。切换全案提案和直播实时投流，试算预算或查看模拟消耗趋势。](docs/assets/liveplan-overview.png)](https://shangjing123.github.io/liveplan-ai/)

LivePlan AI 把商拓和直播运营放进同一个工作台。开播前，团队可以对照历史案例讨论预算分配，生成商户提案。开播后，运营可以跟踪千川消耗与成交，检查任务表现，按投放规则审核 AI 建议。

**想先试用？** 打开[羽绒服专场模拟看板](https://shangjing123.github.io/liveplan-ai/app.html#demo)，或者先看 [2 分 09 秒中文操作实录](https://shangjing123.github.io/liveplan-ai/app.html#demo-video)。两种入口都无需登录千川或填写 API Key。看完视频关掉播放器，就能在同一个看板上练习。

## 选择运行方式

| 你想做什么 | [网页版](https://shangjing123.github.io/liveplan-ai/app.html) | [本地工作台](#本地运行) |
| --- | --- | --- |
| 测算预算、检索案例、生成并导出提案 | 可直接使用 | 可直接使用 |
| 使用模型润色提案 | 可选，配置提案 API Key | 可选，配置提案 API Key |
| 模拟看板、中文视频、审批练习与复盘 | 可直接使用 | 顶栏选择「模拟演示」 |
| 接入真实千川数据与投放操作 | 不提供 | 连接已登录千川的 Chrome，AI 分析需单独配置 |

网页版使用 GitHub Pages 静态部署。在线演示无需登录千川，不会发起真实投放。提案预算和千川账户预算相互独立。

## 开播前做全案提案

以年货节直播为例，20 万元总预算中，60% 的券面贴补占 12 万元，剩余 8 万元用于投流。调整比例后，工作台会重算 GMV、ROI、核销金额和渠道分配。**示例测算用于比较方案，实际成交以平台数据为准。**

[![全案提案工作台，展示预算分配、测算账单和流量渠道拆解](docs/assets/liveplan-workbench.png)](https://shangjing123.github.io/liveplan-ai/app.html#plan)

1. **分配预算**。选择商户、战区和大促节点，调整预算与贴补比例，查看商场和专柜分摊、发券上限与投流占比。
2. **核对案例**。对照行业标杆与商户 SOP，确认流量、货盘、控价、核销和履约策略。点击「测试 60% 语义熔断」可以观察无关查询如何回退到通用规则。
3. **交付提案**。核对引用来源，复制 Markdown、导出 Word 或打印为 PDF。默认使用内置文案，可选 DeepSeek、火山引擎豆包或 OpenAI 兼容接口润色。

检索与脱敏使用浏览器本地演示数据。导入的案例保存在该浏览器中，请只使用已获授权且已脱敏的内容。

## 用模拟直播练习投流

[![羽绒服专场模拟看板，展示 16 项指标、演示视频入口和任务健康度](docs/assets/liveplan-monitor.png)](https://shangjing123.github.io/liveplan-ai/app.html#demo)

进入演示时，全场净成交 ROI 为 **6.93**，高于目标 **6.50**，但最近五分钟只有 **4.04**。从这组数据出发，试着找出哪条素材需要复核。

1. **查趋势和任务**。将「开播趋势」切到每分钟。在「任务健康度」对比试穿实测和街拍短片，两条素材的 ROI 分别为 8.40 和 2.10。
2. **审批暂停建议**。在右下角选择「低效任务」，再展开「AI 配置」，点「采集最新数据并让 AI 看」。核对任务后同意或拒绝，在「调控学习」中查记录。
3. **练习加预算**。给试穿实测追加 200 元。确认框应显示新预算 1200 元。模拟审批只记录演练结果，任务的原始预算保持 1000 元。
4. **模拟下播**。查看总消耗、净成交、追投占比和复盘结论。点击「重置」重新开播。

看板每 3 秒刷新。演示数据、设置和记录只保留在当前页面，重置或重新加载就会清空。AI 回复和建议来自预设规则，演示不会调用真实模型、发送通知或提交投放操作。

## 在本地接入千川

- **监控面板**汇总 16 项指标、分时趋势与任务健康度。结合采集时间和来源，检查净成交 ROI、基础消耗和追投占比。图中数值均为模拟数据。
- **投放 SOP**记录目标 ROI、预算调整规则、直播时段和通知设置。可按需启用 AI 盯盘与钉钉通知。
- **任务审批**支持核对暂停、预算、时长、ROI、新建追投及一键起量等建议。创建任务时可预览表单和截图。
- **调控学习**提供决策、操作和反馈记录，方便团队复盘。

> [!WARNING]
> **本地调控台可以操作真实广告账户。** 初次接入请保留审批模式和 dryRun，核对账户、目标 ROI、金额及执行方式。自动执行、AI 接管、单次真实点击和部分审批操作可能产生广告费用。切到提案或模拟演示不会停止此前已开启的本地后台调度。

## 本地运行

主工作台使用 Node.js 22 或更高版本，无需安装 npm 依赖。使用 Git 和 Bash 的环境可直接运行以下命令。

```bash
git clone https://github.com/shangjing123/liveplan-ai.git
cd liveplan-ai
./start.sh
```

打开[工作台](http://localhost:8765/app.html)。从顶栏进入[全案提案](http://localhost:8765/app.html#plan)、[模拟演示](http://localhost:8765/app.html#demo)或[本地投流调控台](http://localhost:8765/app.html#live)。同一页面内切换保留已输入的提案。刷新前请先导出。停止本地服务请在终端按 Ctrl+C。

### 接入千川

1. 首次接入前，在仓库根目录运行 `cp -n live/config.example.json live/config.json`。填写账户 ID、直播时段和业务规则，清空未使用的密钥占位符。已有配置时先核对当前设置。
2. 按[投流配置说明](live/README.md)启动独立的 Chrome 调试窗口，登录已授权的千川账户，打开投放管理和直播大屏。
3. 在调控台检查工程监控、采集时间和「投放 SOP」。没有接入浏览器时会显示采集告警。已保存的本机状态可能影响生效值，使用前请检查实际参数。

| 默认端口 | 用途 |
| --- | --- |
| `8765` | LivePlan 工作台，由 `LIVEPLAN_PORT` 配置 |
| `8788` | [独立调控台](http://127.0.0.1:8788/preview.html)与扩展接口，由 `PORT` 配置。更换端口需同步调整扩展 |
| `9222` | 独立 Chrome 的本地调试端口 |

## 代码与验证

| 位置 | 职责 |
| --- | --- |
| [工作台入口](app.html) · [页面切换](workspace.js) | 同页切换提案与投流，首次进入投流时加载调控台 |
| [模拟数据源](live/local-backend/public/demo/simulation.js) · [演示控制与视频章节](live/local-backend/public/demo/controls.js) | 复用调控台，提供独立的浏览器内模拟数据、审批和下播复盘 |
| [预算测算](engine/calculator.js) · [案例检索](engine/rag.js) | 财务指标计算、案例排序、检索回退和脱敏导入 |
| [策略生成](engine/ai.js) · [文档导出](engine/exporter.js) | 组装提案、可选模型润色、多格式导出 |
| [本地服务](live/local-backend/server.js) · [调控台](live/local-backend/public/) | 采集调度、状态汇总、规则与动作审批 |
| [采集与执行](live/local-backend/executor/) · [分析与通知](live/local-backend/lib/) | 大屏、趋势、计划、小时、任务、素材库与素材筛选，模型适配及通知 |
| [Chrome 扩展](live/chrome-extension/) · [巡检页](live/qianchuan-live-dashboard/) | 辅助读取页面字段、同步快照、保存巡检记录 |

在仓库根目录执行离线回归测试，无需接入广告账户或模型服务。

```bash
node --test live/local-backend/test/*.test.js live/local-backend/executor/*.test.js
```

更多检查见[后端验证指南](live/local-backend/README.md)和[采集路线说明](live/ARCHITECTURE.md)。

## 本地数据与密钥

- 提案 API Key 暂存于当前标签页的 `sessionStorage`。启用模型润色时，浏览器会把密钥和请求内容发送到所选服务。模型地址、名称与导入的案例保存在浏览器本地。
- 投流的配置、密钥、日志及截图保存在 `live/config.json`、`live/dashboard-settings.json` 和 `live/local-backend/data/` 等本机路径，均由 Git 忽略。请用 `./start.sh` 启动，避免将整个工作目录作为静态文件目录对外提供。
- 投流设置默认只写入本机。显式设置 `LIVEPLAN_GIT_SYNC=1` 后，配置变化可能触发快照提交以及向 `origin` 推送当前分支，包括其他尚未推送的提交。启用前请核对仓库和权限。

## 许可

LivePlan AI 使用 [MIT 许可](LICENSE)。千川投流模块基于开源实现集成和重构，保留[该模块的 MIT 许可](live/LICENSE)。
