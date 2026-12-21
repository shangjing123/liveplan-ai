/**
 * 提案导出引擎
 * 支持：
 * 1. 一键导出带“一页纸核心摘要”的高清 PDF 提案（基于专业打印排版样式）
 * 2. 一键导出 Word (.doc) 提案文档（HTML 转义安全封装，可直接发给商场客户或内部老板评审）
 * 3. 一键复制飞书兼容 Markdown
 */

import { getNodeDisplayName } from './calculator.js?v=20261213b';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 将当前方案序列化为结构化 Markdown（贴合字节飞书文档粘贴习惯）
 */
export function buildPlanMarkdown(params, metrics, plan) {
  const lines = [];
  lines.push(`# ${plan.summary.headline}`);
  lines.push(`> 生成时间：${plan.generatedAt} ｜ 模式：${plan.modeLabel}`);
  lines.push('');
  lines.push('## 0. 一页纸核心摘要（Executive Summary）');
  lines.push(plan.summary.oneLiner);
  lines.push('');
  lines.push(`- **总预算**：${metrics.totalBudget} 万元（券面补贴 ${metrics.subsidyBudget} 万 / 投流及备用 ${metrics.adBudget} 万）`);
  lines.push(`- **三档 GMV 目标**：保底 ${metrics.floorGmv} 万 ｜ **基准 ${metrics.baseGmv} 万** ｜ 冲刺 ${metrics.sprintGmv} 万`);
  lines.push(`- **预估投流 ROI**：1:${metrics.estAdRoi}（综合 ROI 1:${metrics.overallRoi} ｜ 预估 GPM ¥${metrics.estGpm} ｜ UV价值 ¥${metrics.estUvValue}）`);
  lines.push(`- **预估核销 GMV**：${metrics.estRedeemedGmv} 万元（预估核销率 ${metrics.estRedemptionRatePct}% ｜ AOV ¥${metrics.avgAov}）`);
  lines.push('');
  plan.summary.highlights.forEach((h) => lines.push(`- ${h}`));
  lines.push('');

  lines.push('## 1. GMV 目标拆解与预算分配（代码引擎精确核算）');
  lines.push(plan.gmvStrategy.rationale);
  lines.push('');
  lines.push('### 1.1 预算分配明细');
  lines.push('| 预算科目 | 占比 | 金额（万元） | 核心用途 |');
  lines.push('| :--- | :---: | :---: | :--- |');
  metrics.budgetBreakdown.forEach((b) => {
    lines.push(`| ${b.item} | ${b.ratioPct}% | ${b.amountWan} | ${b.purpose} |`);
  });
  lines.push('');
  lines.push('### 1.2 四维流量渠道 GMV 拆解');
  lines.push('| 流量渠道 | 目标占比 | 预估 GMV（万元） | 核心打法 |');
  lines.push('| :--- | :---: | :---: | :--- |');
  metrics.channels.forEach((c) => {
    lines.push(`| ${c.name} | ${c.sharePct}% | ${c.gmvWan} | ${c.tactic} |`);
  });
  lines.push('');
  lines.push('### 1.3 节点执行节奏');
  plan.gmvStrategy.pacing.forEach((p) => lines.push(`- ${typeof p === 'string' ? p : p.text}`));
  lines.push('');

  lines.push('## 2. 货盘/选品与优惠机制设计');
  lines.push('| 券面名称 | 货盘定位 | 单张总差价（商场出资） | 最大发券量 | 预计券GMV | 使用规则 |');
  lines.push('| :--- | :--- | :---: | :---: | :---: | :--- |');
  plan.merchandising.coreVouchers.forEach((v) => {
    lines.push(`| ${v.name} | ${v.role} | ¥${v.unitSubsidy}（¥${v.mallUnitCost}） | ${v.maxIssueCount}张 | ${v.estGmvContributionWan}万 | ${v.rule} |`);
  });
  lines.push('');
  if (plan.merchandising.coSubsidyNote) {
    lines.push(`> ${plan.merchandising.coSubsidyNote}`);
    lines.push('');
  }
  lines.push(`**主推核心品牌**：${plan.merchandising.keyBrands}`);
  lines.push('');
  lines.push(`### ${plan.merchandising.luxuryIsolation.title}`);
  lines.push(`- **不参与全场直降黑名单**：${plan.merchandising.luxuryIsolation.blacklist}`);
  plan.merchandising.luxuryIsolation.measures.forEach((m) => lines.push(`- ${m}`));
  lines.push('');

  lines.push('## 3. 历史同类/同期标杆案例对比与数据佐证');
  lines.push(plan.benchmark.summary);
  lines.push('');
  lines.push('| 标杆案例 | 来源维度 | 总预算 | 实际 GMV | 投流 ROI | 核销率 | 核心成功经验 |');
  lines.push('| :--- | :---: | :---: | :---: | :---: | :---: | :--- |');
  plan.benchmark.takeaways.forEach((t) => {
    lines.push(`| ${t.title} | ${t.sourceType} | ${t.budgetWan}万 | ${t.actualGmvWan}万 | 1:${t.adRoi} | ${t.redemptionRatePct}% | ${t.keyLearn} |`);
  });
  lines.push('');

  lines.push('## 4. 风险预案与复盘核心指标定义');
  plan.riskAndReview.risks.forEach((r) => {
    lines.push(`- **${r.risk}**`);
    lines.push(`  - 触发阈值：${r.trigger}`);
    lines.push(`  - 应急动作：${r.action}`);
  });
  lines.push('');
  lines.push('### 4.1 复盘核心考核看板');
  lines.push('| 考核指标 | 目标红线 | 责任人 |');
  lines.push('| :--- | :--- | :--- |');
  plan.riskAndReview.reviewKpis.forEach((k) => {
    lines.push(`| ${k.metric} | ${k.target} | ${k.owner} |`);
  });

  return lines.join('\n');
}

/**
 * 一键导出 Word (.doc) 文件（HTML-Word 兼容封装，打开即排版精美的提案）
 */
export function exportToWord(params, metrics, plan) {
  const safeNode = getNodeDisplayName(params.node).replace(/[\\/:*?"<>|\s·]+/g, '_');
  const safeMall = (params.mallName || '奥莱').replace(/[\\/:*?"<>|\s]+/g, '_');
  const filename = `${safeMall}_${safeNode}_提案_${metrics.totalBudget}万预算.doc`;

  const htmlContent = `
  <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
  <head><meta charset='utf-8'><title>${esc(plan.summary.headline)}</title>
  <style>
    body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #1f2329; line-height: 1.6; font-size: 10.5pt; }
    h1 { color: #1d4ed8; font-size: 18pt; border-bottom: 2px solid #1d4ed8; padding-bottom: 6px; }
    h2 { color: #0f172a; font-size: 13pt; margin-top: 18px; background: #eff6ff; padding: 6px 10px; border-left: 4px solid #2563eb; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 9.5pt; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: bold; }
    .kpi-box { background: #f8fafc; border: 1px solid #bfdbfe; padding: 12px; margin: 10px 0; }
    .warn-box { background: #fff7ed; border: 1px solid #fed7aa; padding: 10px; margin: 10px 0; }
  </style>
  </head>
  <body>
    <h1>${esc(plan.summary.headline)}</h1>
    <p style="color:#64748b;font-size:9pt;">生成引擎：LivePlan AI（代码引擎防幻觉核算）｜ 生成时间：${esc(plan.generatedAt)}</p>

    <h2>0. 一页纸核心摘要（Executive Summary）</h2>
    <div class="kpi-box">
      <p><b>核心战略：</b>${esc(plan.summary.oneLiner)}</p>
      <table>
        <tr><th>总预算</th><th>保底 GMV</th><th>基准目标 GMV</th><th>冲刺 GMV</th><th>投流 ROI / GPM</th><th>预估核销 GMV</th></tr>
        <tr>
          <td><b>${metrics.totalBudget} 万元</b></td>
          <td>${metrics.floorGmv} 万元</td>
          <td style="color:#1d4ed8;"><b>${metrics.baseGmv} 万元</b></td>
          <td>${metrics.sprintGmv} 万元</td>
          <td><b>1:${metrics.estAdRoi}</b> (GPM ¥${metrics.estGpm})</td>
          <td>${metrics.estRedeemedGmv} 万元 (${metrics.estRedemptionRatePct}%)</td>
        </tr>
      </table>
      <ul>${plan.summary.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    </div>

    <h2>1. GMV 目标拆解与预算分配</h2>
    <p>${esc(plan.gmvStrategy.rationale)}</p>
    <table>
      <tr><th>预算科目</th><th>占比</th><th>金额（万元）</th><th>核心用途</th></tr>
      ${metrics.budgetBreakdown.map((b) => `<tr><td>${esc(b.item)}</td><td>${b.ratioPct}%</td><td>${b.amountWan}</td><td>${esc(b.purpose)}</td></tr>`).join('')}
    </table>
    <table>
      <tr><th>四维流量渠道</th><th>贡献占比</th><th>预估 GMV（万元）</th><th>核心打法</th></tr>
      ${metrics.channels.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.sharePct}%</td><td>${c.gmvWan}</td><td>${esc(c.tactic)}</td></tr>`).join('')}
    </table>
    <ul>${plan.gmvStrategy.pacing.map((p) => `<li>${esc(typeof p === 'string' ? p : p.text)}</li>`).join('')}</ul>

    <h2>2. 货盘/选品与优惠机制设计</h2>
    <table>
      <tr><th>券面名称</th><th>货盘定位</th><th>单张差价(商场贴)</th><th>最大发券量</th><th>预计券GMV</th><th>使用规则</th></tr>
      ${plan.merchandising.coreVouchers.map((v) => `<tr><td>${esc(v.name)}</td><td>${esc(v.role)}</td><td>¥${v.unitSubsidy}(¥${v.mallUnitCost})</td><td>${v.maxIssueCount}张</td><td>${v.estGmvContributionWan}万</td><td>${esc(v.rule)}</td></tr>`).join('')}
    </table>
    <p style="font-size:9pt;color:#475569;">${esc(plan.merchandising.coSubsidyNote || '')}</p>
    <p><b>主推核心品牌：</b>${esc(plan.merchandising.keyBrands)}</p>
    <div class="warn-box">
      <p><b>${esc(plan.merchandising.luxuryIsolation.title)}</b></p>
      <p><b>不参与全场直降黑名单：</b>${esc(plan.merchandising.luxuryIsolation.blacklist)}</p>
      <ul>${plan.merchandising.luxuryIsolation.measures.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
    </div>

    <h2>3. 历史同类/同期标杆案例对比与数据佐证</h2>
    <p>${esc(plan.benchmark.summary)}</p>
    <table>
      <tr><th>标杆案例</th><th>来源</th><th>预算</th><th>实际 GMV</th><th>投流 ROI</th><th>核销率</th><th>核心经验</th></tr>
      ${plan.benchmark.takeaways.map((t) => `<tr><td>${esc(t.title)}</td><td>${esc(t.sourceType)}</td><td>${t.budgetWan}万</td><td>${t.actualGmvWan}万</td><td>1:${t.adRoi}</td><td>${t.redemptionRatePct}%</td><td>${esc(t.keyLearn)}</td></tr>`).join('')}
    </table>

    <h2>4. 风险预案与复盘核心指标定义</h2>
    ${plan.riskAndReview.risks.map((r) => `<p><b>${esc(r.risk)}</b><br/>触发阈值：${esc(r.trigger)}<br/>应急动作：${esc(r.action)}</p>`).join('')}
    <table>
      <tr><th>考核指标</th><th>目标红线</th><th>责任人</th></tr>
      ${plan.riskAndReview.reviewKpis.map((k) => `<tr><td>${esc(k.metric)}</td><td>${esc(k.target)}</td><td>${esc(k.owner)}</td></tr>`).join('')}
    </table>
  </body></html>`;

  const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 一键导出 PDF（调用浏览器原生高精度打印排版，自动隐藏左右操作栏，保留一页纸摘要与完整方案）
 */
export function exportToPdf() {
  window.print();
}
