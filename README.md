<p align="center">
  <img src="docs/assets/liveplan-workbench.png" alt="LivePlan AI 工作台界面：展示预算池与贴补配比双滑杆、实时测算账单卡及四维流量渠道拆解" width="920">
</p>

<h1 align="center">LivePlan AI</h1>

<p align="center">
  面向抖音生活服务 KA 商拓与综合商业运营的轻量化大促全案 AI 工作台。<br>
  确定性财务算账、双层租户隔离 RAG 检索、三层自动化脱敏 ETL 与 5 维弹出式大纲拍板一体化交付。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.0.0--mvp-18181b?style=flat-square" alt="Version 1.0.0-mvp">
  <img src="https://img.shields.io/badge/Zero--Build-ES%20Modules-1c6e40?style=flat-square" alt="Zero-Build ES Modules">
  <img src="https://img.shields.io/badge/RAG-Dual--Layer%20%2B%2060%25%20Fuse-3f3f46?style=flat-square" alt="Dual-Layer RAG">
  <img src="https://img.shields.io/badge/LLM-DeepSeek%20%7C%20Doubao%20%7C%20OpenAI-0e42d2?style=flat-square" alt="OpenAI Compatible">
  <img src="https://img.shields.io/badge/License-MIT-71717a?style=flat-square" alt="MIT License">
</p>

<p align="center">
  <a href="https://shangjing123.github.io/liveplan-ai/"><strong>项目介绍主页</strong></a>
  ·
  <a href="https://shangjing123.github.io/liveplan-ai/app.html"><strong>在线交互工作台</strong></a>
  ·
  <a href="#五分钟快速启动"><strong>五分钟快速启动</strong></a>
  ·
  <a href="https://github.com/shangjing123/liveplan-ai/issues"><strong>提交 Issue</strong></a>
</p>

> [!NOTE]
> 在线版本为安全可交互的纯前端演示环境：默认启用**免 Key 演示模式**，所有算账、双层 RAG 检索、三层脱敏切片入库均在当前浏览器内完成；如需体验真实大模型文案润色，可点击工作台右上角「**配置 API Key**」填写 DeepSeek / 火山引擎豆包 / OpenAI 兼容 Key（仅存当前标签页 `sessionStorage`，关闭即清除，绝不上传至第三方服务器）。

> [!IMPORTANT]
> **脱敏演示 MVP 声明**：项目内置的租户「北辰商业集团 · 大连北辰奥特莱斯（`tenant_id: beichen-dl`）」、15 份 L1 公共标杆与 5 条 L2 私有 SOP 均为 100% 虚拟脱敏教学/演示数据，不涉及任何真实企业保密流水或商业机密。

## 什么是 LivePlan AI？

LivePlan AI 是一套专为本地生活大促 KA 商拓场景设计的「**代码算账，AI 写策略**」全案策划工作台。它通过三步式引导（参数与预算博弈 → 双层 RAG 核验与 5 维大纲拍板 → 云文档终版交付），将原本需要数小时反复拉齐的奥特莱斯大促直播方案压缩至分钟级产出。

项目采用零构建、零后端依赖的纯原生 ES Modules 架构，无账号体系、无埋点遥测。所有 GMV、投流 ROI、综合 ROI、场均 GPM、UV 价值与商场/专柜联合分摊发券量均由确定性代码引擎实时锁定核算，彻底消除大模型在 ToB 提案中常见的算账幻觉。

## 五大核心模块

| 模块路径 | 核心职责 | 关键能力 |
| --- | --- | --- |
| [`engine/calculator.js`](engine/calculator.js) | 确定性双支柱财务与 KPI 测算引擎 | 锚定 L1 标杆投产比、55%–65% 黄金配比拐点、商场 25%+专柜 75% 联合分摊、GPM/UV 透明推导 |
| [`engine/rag.js`](engine/rag.js) | 双层知识库隔离检索 + 三层自动化脱敏 ETL | L1/L2 租户隔离、Hybrid+Rerank 分项打分、60% 语义阈值动态熔断、Regex→NER→等比扰动脱敏 |
| [`engine/ai.js`](engine/ai.js) | 双模式全案组装与大模型润色引擎 | 响应 Q1–Q5 大纲选项与战区/季节动态文案适配、内置免 Key 引擎 + OpenAI 兼容 API 实时润色 |
| [`engine/exporter.js`](engine/exporter.js) | 多格式提案导出与安全转义引擎 | 一键复制飞书兼容 Markdown、导出排版精美的 Word (`.doc`) 与高精度打印版 PDF |
| [`app.js`](app.js) / [`app.html`](app.html) | 极简三步交互工作台与 API Key 预留入口 | 默认收起侧栏 + `⌘K` 检索、统一高精度双滑杆、行内弹出式大纲浮层、右侧 Chunk 溯源与 ETL 抽屉 |

## 在线演示模式 vs. 自定义 API Key 模式

| 能力项 | 在线免 Key 演示模式（默认） | 填写自定义 API Key 模式 |
| --- | --- | --- |
| 三步工作流、双滑杆实时测算与 5 维大纲拍板 | 完整可用 | 完整可用 |
| GMV / ROI / GPM / 联合分摊发券量核算 | 代码引擎确定性锁定 | 代码引擎确定性锁定（严禁大模型修改数字） |
| 双层 RAG 检索、60% 熔断与三层脱敏入库 | 浏览器本地模拟 + `localStorage` 持久化 | 浏览器本地模拟 + `localStorage` 持久化 |
| 终版全案总纲与博弈分析文案 | 内置策略引擎毫秒级生成 | 实时请求 DeepSeek / 火山豆包 / OpenAI 接口润色 |
| 密钥与数据去向 | 无需密钥，纯本地运行 | Key 仅存当前标签页 `sessionStorage`，关闭即清空 |

## 运行环境要求

- **在线体验**：任意现代浏览器直接访问 [GitHub Pages 介绍主页](https://shangjing123.github.io/liveplan-ai/) 或 [在线工作台](https://shangjing123.github.io/liveplan-ai/app.html)
- **本地运行**：Python 3（或任意静态文件服务器），**无需安装 Node.js 或执行打包构建**

## 五分钟快速启动

### 1. 克隆仓库

```bash
git clone https://github.com/shangjing123/liveplan-ai.git
cd liveplan-ai
```

### 2. 启动本地静态服务

```bash
./start.sh
# 或直接使用 Python 3 启动：
python3 -m http.server 8765
```

在浏览器打开：
- 项目介绍主页：`http://localhost:8765/`
- 在线交互工作台：`http://localhost:8765/app.html`

### 3. 预留 API Key 配置方式（可选）

1. **推荐（页面直填）**：在工作台右上角点击「**配置 API Key**」按钮，一键选择 `DeepSeek` / `火山引擎豆包`（Model 需填方舟推理接入点 ID `ep-...`） / `OpenAI` 预设并填入 Key 保存即可。
2. **本地模板参考**：仓库内置 [`config.example.js`](config.example.js) 供查看字段说明；真实 Key 切勿写入代码或提交至公开仓库（`.env` / `config.local.js` 已加入 `.gitignore`）。

## 核心使用流程

```text
Step 1 商业参数与预算博弈（拖动双滑杆实时看右侧测算账单）
  → Step 2 双层 RAG 核验（L1/L2 打分 + 60% 熔断）& 行内浮层拍板 Q1–Q5
  → Step 3 终版云文档交付（右侧抽屉溯源核验 + Markdown / Word / PDF 导出）
```

### 验证 60% 语义阈值熔断

在 Step 1 点击「**测试 60% 语义熔断**」（或输入任意非奥莱直播领域词汇如 `火锅店开业`），右侧账单状态栏与 Step 2 将立即触发 **< 60% 熔断**，自动拦截无关 L2 私有切片召回并降级为行业通用规则，防止幻觉拼凑。

### 验证三层自动化脱敏入库 ETL

点击工作台右上角盾牌图标（或侧栏「三层脱敏入库 ETL」），在右侧滑出抽屉中执行：
1. **L1 Regex 掩码层**：拦截手机号、内部工号、邮箱；
2. **L2 泛化 NER 替换层**：将真实商场主体与姓氏职衔泛化为带地域/体量属性的检索标签；
3. **L3 数值等比扰动层**：财务绝对金额统一乘以 `0.90` 隐秘系数，抹去真实流水的同时保证 ROI 比例零失真；
4. 点击写入 L2 私有库后，新切片将持久化并立即参与实时召回与引用溯源。

## 本地数据、隐私与安全边界

- **零服务端留存**：本项目为纯静态前端应用，不存在自建后端服务器，不收集任何用户输入或 API Key。
- **密钥隔离策略**：在页面弹窗填写的 API Key 仅写入浏览器 `sessionStorage`，关闭标签页自动销毁；非敏感接口 URL 与模型名保存在 `localStorage`。
- **XSS 与导出安全**：所有用户输入与脱敏切片在渲染 HTML 及导出 Word 文档前均经过严格转义处理。

## License

本项目基于 [MIT License](LICENSE) 开源，欢迎用于学习研究与作品集展示。
