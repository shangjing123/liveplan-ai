/**
 * LivePlan AI 主交互控制器（Visitly 暖石白 + 墨黑极简专业工作台）
 * 核心交互升级：
 * 1. 暖石分组侧栏 + ⌘K 快捷检索 + 顶栏上下文主按钮（随时一步直达）
 * 2. Step 1 紧凑一屏矩阵：4 格指标带 + 健康核验条 + 6 档可点击配比块 + 底部参数与渠道拆解
 * 3. Step 2 Visitly 行内策略矩阵 + 上下文键值对浮层（切换不跳动滚动条，Esc 一键关闭）
 * 4. Step 3 瑞士网格风极简云文档 + 右侧抽屉批注溯源与三层脱敏 ETL
 */

import {
  retrieveDualLayerRAG,
  runThreeLayerDesensitization,
  commitChunkToL2,
  getAllL2Chunks,
  clearUploadedL2Chunks
} from './engine/rag.js?v=20261220v';
import {
  calculatePlanMetrics,
  getNodeDisplayName,
  isWinterOrNortheast
} from './engine/calculator.js?v=20261220v';
import { generateFullPlan } from './engine/ai.js?v=20261220v';
import { buildPlanMarkdown, exportToWord, exportToPdf } from './engine/exporter.js?v=20261220v';

const RAW_DESENSITIZE_SAMPLE = `【内部复盘草稿】对接人：大连银泰奥特莱斯 王经理（手机 13841188899，内部工号 BYT-9042）。
去年年货节羽绒服 BigDay 全案预算 22 万元，最终跑出 610 万元 GMV，本地推投流 ROI 1:14.8，场均 GPM 突破 4200 元。
复盘暴露 2 个痛点：1）部分专柜导购趁 850代1000 补贴力度大，自己拿亲友手机号囤券线下核销套取商场补贴，后续必须要求收银 POS 流水与团购核销码 100% 绑定稽核；2）暴雪降温导致首周末核销率跌破 35%，紧急延期 7 天并叠加热饮/停车礼遇后拉回正常水位。`;

const ICONS = {
  link: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  chevronDown: `<svg class="icon icon-sm" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>`,
  arrowLeft: `<svg class="icon icon-sm" viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  copy: `<svg class="icon icon-sm" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  fileText: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  download: `<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOutlineSchema(params) {
  const isColdNE = isWinterOrNortheast(params.region, params.node);
  const isWinterNode = String(params.node || '').includes('羽绒') || String(params.node || '').includes('双11');
  return [
    {
      key: 'trafficMode',
      tag: 'Q1',
      type: 'radio',
      title: '流量场与起号打法',
      subtitle: '本地推 / 巨量千川 vs 自然流冷启',
      citePrefix: 'L2-DOC-03',
      options: [
        { val: 'subsidy_organic', label: '重补贴撬自然流（推荐）', desc: '高券面贴补拉升 CVR + 150+ 职人矩阵挂 POI 吃满零成本自然成交，稳守投流 ROI' },
        { val: 'paid_top1', label: '商业化强投冲榜流', desc: '开播前 2h 本地推/千川放量抢占同城团购热销榜 TOP1，拉升冲刺 GMV 天花板' },
        { val: 'balanced_4d', label: '四维人货场均衡联动', desc: '官号日不落走播 + 本地达人探店 + 职人矩阵 + 平台 S 级大促 IP 四端共振' }
      ]
    },
    {
      key: 'voucherTier',
      tag: 'Q2',
      type: 'radio',
      title: '货盘排品与券面梯度',
      subtitle: '商场 25% + 专柜 75% 联合分摊',
      citePrefix: null,
      options: [
        { val: 'winter_850', label: `高客单${isWinterNode ? '冬装' : '全馆'}王牌：850代1000 + 420代500（推荐）`, desc: '匹配高客单主力服饰 AOV（¥800+），79代100 整点憋单拉停留与互动率' },
        { val: 'aggressive_820', label: '极限穿透破价：820代1000 + 415代500', desc: '单张重贴 180 元打穿同城心智，拉升 CVR，代码自动按净核销重算发券上限' },
        { val: 'freq_420', label: '中客单高频连带：主推 420代500（占60%池）', desc: '降低单笔决策门槛，提升全周期核销率与家庭客群跨柜连带复购' }
      ]
    },
    {
      key: 'luxuryMode',
      tag: 'Q3',
      type: 'radio',
      title: '高奢 / 轻奢价盘控价',
      subtitle: 'C牌 / M牌防破价隔离机制',
      citePrefix: 'L2-DOC-01',
      options: [
        { val: 'pos_dark_subsidy', label: 'POS 底层屏蔽 + 满3000赠200礼金暗补（推荐）', desc: '严格遵循 L2 租户控价红线，零破价罚款风险，用非奢品礼金承接跨业态连带' },
        { val: 'vip_closed_day', label: '独立 VIP 闭店答谢日导流', desc: '不触碰线上明面价盘，直播间核销满 2000 元自动获赠高奢区 VIP 闭店茶歇邀约' },
        { val: 'basic_notice', label: '轻量化公示 + 服务台秒退兜底', desc: '仅商详页黑名单置顶提示 + 主播标准防客诉口播，降低跨部门联调成本' }
      ]
    },
    {
      key: 'antiFraudLevel',
      tag: 'Q4',
      type: 'radio',
      title: '核销内控防套补稽核',
      subtitle: '防专柜导购私自囤券线下核销',
      citePrefix: 'L2-DOC-02',
      options: [
        { val: 'strict_4layer', label: '四道最高级反套补稽核（推荐）', desc: '实名限购 + 600+ 员工号反查预警 + POS 同分钟流水强绑定 + 反套补承诺函' },
        { val: 'standard_check', label: '标准风控稽核（限购 + T+1 抽检）', desc: '单实名限购 2 张 + 异常扎堆核销专柜 T+1 人工抽检，兼顾核销效率' }
      ]
    },
    {
      key: 'extraModules',
      tag: 'Q5',
      type: 'multi',
      title: '履约保障与执行 SOP',
      subtitle: '可多选叠加一线应急预案',
      citePrefix: isColdNE ? 'L2-DOC-05' : null,
      options: [
        { val: 'roi_fuse', label: '本地推/千川 2 小时 ROI 熔断止损 SOP', desc: '低于 1:9.5 自动切定向包 + 加热高转化职人爆款短视频' },
        {
          val: 'winter_delay',
          label: isColdNE ? '东北冬季暴雪降温核销保障包' : '极端天气 / 客流波动核销保障包',
          desc: isColdNE ? '提前 48h 延期 7 天 + 暖冬热饮 + 延长 4h 免费停车' : '提前 48h 延期 7 天 + 饮品券 + 延长 4h 免费停车'
        },
        { val: 'brand_signoff', label: '开播前 D-5 专柜结算分摊书面签核清单', desc: '前置锁定白名单专柜分摊比例与履约权责，维护大促 DSR 评分' }
      ]
    }
  ];
}

function loadLlmConfig() {
  let baseCfg = { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' };
  try {
    const saved = JSON.parse(localStorage.getItem('liveplan_llm_meta') || 'null');
    if (saved && saved.baseUrl) baseCfg = saved;
  } catch {
    // 忽略
  }
  let apiKey = '';
  try {
    apiKey = sessionStorage.getItem('liveplan_llm_apikey') || '';
  } catch {
    apiKey = '';
  }
  return { ...baseCfg, apiKey };
}

const state = {
  currentStep: 1,
  activeRagTab: 'L2',
  chartMode: 'gmv',
  openPopoverKey: null,
  params: {
    mallName: '大连北辰奥特莱斯',
    region: '东北-大连',
    node: '年前羽绒服大促',
    budgetWan: 20,
    subsidyRatioPct: 60,
    constraints: [
      '防范高奢破价（如Coach不参券）',
      '防店员线下核销套补',
      '强推职人矩阵拉自然流',
      '绑定官方大促IP资源'
    ],
    customNote: ''
  },
  outlineChoices: {
    trafficMode: 'subsidy_organic',
    voucherTier: 'winter_850',
    luxuryMode: 'pos_dark_subsidy',
    antiFraudLevel: 'strict_4layer',
    extraModules: ['winter_delay', 'roi_fuse', 'brand_signoff']
  },
  ragResult: null,
  selectedL1Ids: new Set(),
  metrics: null,
  plan: null,
  pendingNewChunk: null,
  llmConfig: loadLlmConfig(),
  isGenerating: false
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2400);
}

function invalidatePlan() {
  state.plan = null;
}

function syncWeatherModuleByContext() {
  const isColdNE = isWinterOrNortheast(state.params.region, state.params.node);
  const current = state.outlineChoices.extraModules || [];
  if (isColdNE && !current.includes('winter_delay')) {
    state.outlineChoices.extraModules = [...current, 'winter_delay'];
  } else if (!isColdNE && current.includes('winter_delay')) {
    state.outlineChoices.extraModules = current.filter((v) => v !== 'winter_delay');
  }
}

function getSelectedL1Cases() {
  if (!state.ragResult) return [];
  return state.ragResult.topL1Cases.filter((c) => state.selectedL1Ids.has(c.id));
}

function updateHeaderContext() {
  const stepNames = { 1: '参数与预算博弈', 2: 'RAG 与大纲拍板', 3: '云文档终版交付' };
  const pageTitles = { 1: '大促全案策划', 2: '双层 RAG 与大纲拍板', 3: 'KA 全案云文档终版' };
  const ctaLabels = { 1: '下一步：大纲拍板', 2: '生成云文档终版', 3: '导出 PDF 提案' };

  if ($('breadcrumbStep')) $('breadcrumbStep').textContent = stepNames[state.currentStep];
  if ($('pageMainTitle')) $('pageMainTitle').textContent = pageTitles[state.currentStep];
  if ($('btnPrimaryFlowLabel')) $('btnPrimaryFlowLabel').textContent = ctaLabels[state.currentStep];
  if ($('headerBudgetVal')) $('headerBudgetVal').textContent = `${state.params.budgetWan}万`;
  if ($('headerQuickNode')) $('headerQuickNode').value = state.params.node;
}

function renderCiteChip(citeId) {
  if (!citeId) return '';
  return `<span class="cite-chip no-print" data-cite-id="${escapeHtml(citeId)}" title="点击在右侧核验原始 Chunk">${ICONS.link} ${escapeHtml(citeId)}</span>`;
}

function openCitationDrawer(citeId) {
  const chunk =
    (state.ragResult?.allL2Chunks || []).find((c) => c.id === citeId) ||
    getAllL2Chunks().find((c) => c.id === citeId);
  if (!chunk) return showToast('未找到该切片原文');
  const s = chunk.scores || { metaScore: 92, bm25Score: 86, vectorScore: 90, rerankScore: 90 };
  $('citationDrawerBody').innerHTML = `
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
      <span class="tag tag-ink">${escapeHtml(chunk.id)}</span>
      <span class="tag tag-neutral">${escapeHtml(chunk.tenantId)}</span>
      <span class="tag tag-sage">Rerank ${s.rerankScore}%</span>
    </div>
    <div style="font-size:14px;font-weight:600;color:var(--text-primary);margin-bottom:4px;">${escapeHtml(chunk.docTitle)}</div>
    <div style="font-size:12px;color:var(--text-tertiary);margin-bottom:12px;">${escapeHtml(chunk.docCategory)} · ${escapeHtml(chunk.chunkTitle)}</div>
    <div class="score-row" style="margin-bottom:14px;padding:8px 10px;background:var(--bg-subtle);border:1px solid var(--border-hairline);border-radius:6px;">
      <span>META <b>${s.metaScore}%</b></span>
      <span>BM25 <b>${s.bm25Score}%</b></span>
      <span>VECTOR <b>${s.vectorScore}%</b></span>
    </div>
    <div class="field-label">原始知识库切片正文</div>
    <div class="chunk-preview-box">${escapeHtml(chunk.content)}</div>
  `;
  $('drawerCitationBackdrop').classList.add('open');
}

function goToStep(step) {
  state.currentStep = step;
  state.openPopoverKey = null;
  ['paneStep1', 'paneStep2', 'paneStep3'].forEach((id, idx) => {
    $(id).style.display = idx + 1 === step ? 'block' : 'none';
  });
  ['navStep1', 'navStep2', 'navStep3'].forEach((id, idx) => {
    $(id)?.classList.toggle('active', idx + 1 === step);
  });
  updateHeaderContext();
  $('wizardScroll').scrollTop = 0;
}

function runRagRetrieval(autoSelectTop3 = false) {
  const res = retrieveDualLayerRAG(state.params, 4, 5);
  state.ragResult = res;
  if ($('drawerL2Count')) $('drawerL2Count').textContent = getAllL2Chunks().length;

  const visibleIds = new Set(res.topL1Cases.map((c) => c.id));
  if (autoSelectTop3) {
    state.selectedL1Ids = new Set(res.topL1Cases.slice(0, 3).map((c) => c.id));
  } else {
    const pruned = [...state.selectedL1Ids].filter((id) => visibleIds.has(id));
    state.selectedL1Ids =
      pruned.length > 0 ? new Set(pruned) : new Set(res.topL1Cases.slice(0, 3).map((c) => c.id));
  }
}

/**
 * 渲染 Step 1 紧凑矩阵（6 档补贴配比交互块 + 4 格 KPI 带 + 渠道拆解）
 */
function updateBudgetLegends() {
  const b = Number(state.params.budgetWan);
  const subPct = Number(state.params.subsidyRatioPct);
  const adPct = 100 - subPct;
  const subWan = ((b * subPct) / 100).toFixed(1);
  const adWan = ((b * adPct) / 100).toFixed(1);

  if ($('budgetDisplay')) $('budgetDisplay').textContent = `${b} 万`;
  if ($('subsidyLegend')) $('subsidyLegend').textContent = `${subPct}% · ${subWan}万`;
  if ($('adLegend')) $('adLegend').textContent = `/ 投流 ${adPct}% · ${adWan}万`;
  if ($('rangeBudget')) $('rangeBudget').value = b;
  if ($('rangeSubsidy')) $('rangeSubsidy').value = subPct;

  const budgetPct = ((b - 5) / (60 - 5)) * 100;
  const subSliderPct = ((subPct - 30) / (80 - 30)) * 100;
  $('rangeBudget')?.style.setProperty('--pct', `${budgetPct.toFixed(1)}%`);
  $('rangeSubsidy')?.style.setProperty('--pct', `${subSliderPct.toFixed(1)}%`);

  updateStep1Matrix();
}

function updateStep1Matrix() {
  const previewRag = retrieveDualLayerRAG(state.params, 4, 5);
  const previewCases = previewRag.topL1Cases.slice(0, 3);
  const m = calculatePlanMetrics(state.params, previewCases, state.outlineChoices);

  if ($('pageSubSummary')) {
    $('pageSubSummary').textContent = `${state.params.mallName || 'KA 商户'} · ${getNodeDisplayName(state.params.node)} · 代码层锁定算账`;
  }

  // 右侧 Stripe 账单式实时汇总卡
  if ($('liveHeroGmv')) $('liveHeroGmv').textContent = `${m.baseGmv} 万`;
  if ($('vbcRangeText')) $('vbcRangeText').textContent = `保底 ${m.floorGmv} 万 — 冲刺 ${m.sprintGmv} 万`;
  if ($('liveAdRoi')) $('liveAdRoi').textContent = `1:${m.estAdRoi}`;
  if ($('liveOverallRoi')) $('liveOverallRoi').textContent = `1:${m.overallRoi}`;
  if ($('liveGpmLine')) $('liveGpmLine').textContent = `¥${m.estGpm} · UV ¥${m.estUvValue}`;
  if ($('liveRedeemedGmv')) $('liveRedeemedGmv').textContent = `${m.estRedeemedGmv} 万 (${m.estRedemptionRatePct}%)`;
  if ($('liveRagCount')) {
    $('liveRagCount').textContent = previewRag.circuitBreaker.triggered
      ? '触发 60% 语义熔断'
      : `L1×${previewCases.length} · L2×${previewRag.topL2Chunks.length}`;
  }

  const spotEl = $('liveSweetSpot');
  const subPct = Number(state.params.subsidyRatioPct);
  if (spotEl) {
    if (previewRag.circuitBreaker.triggered) {
      spotEl.className = 'receipt-status-line danger';
      spotEl.innerHTML = `<span>● 60% 语义阈值熔断生效：已拦截无关私有切片召回</span>`;
    } else if (subPct >= 55 && subPct <= 65) {
      spotEl.className = 'receipt-status-line optimal';
      spotEl.innerHTML = `<span>● 处于 55%–65% 黄金配比区间，补贴与冷启最佳共振</span>`;
    } else if (subPct < 55) {
      spotEl.className = 'receipt-status-line warn';
      spotEl.innerHTML = `<span>● 补贴占比偏低（${subPct}%），建议拉升至 55%–65% 降买量成本</span>`;
    } else {
      spotEl.className = 'receipt-status-line warn';
      spotEl.innerHTML = `<span>● 商业化投流偏薄（${100 - subPct}%），建议回调至 55%–65% 保冷启</span>`;
    }
  }

  if ($('liveChannelBars')) {
    $('liveChannelBars').innerHTML = m.channels
      .map(
        (c) => `
        <div class="receipt-ch-row">
          <div class="receipt-ch-top">
            <span>${escapeHtml(c.name.split('（')[0])}</span>
            <span><strong>${c.gmvWan}万</strong> (${c.sharePct}%)</span>
          </div>
          <div class="thin-bar-track"><div class="thin-bar-fill" style="width:${c.sharePct}%;"></div></div>
        </div>`
      )
      .join('');
  }
}

/**
 * 渲染 STEP 2：Visitly 行内策略矩阵 + 上下文键值对弹出浮层 + 双层 RAG 核验
 */
function renderStep2() {
  const scrollContainer = $('wizardScroll');
  const prevScrollTop = scrollContainer ? scrollContainer.scrollTop : 0;
  if (!state.ragResult) runRagRetrieval(true);

  const res = state.ragResult;
  const selectedL1 = getSelectedL1Cases();
  const hitL2 = res.topL2Chunks || [];
  const cb = res.circuitBreaker;

  state.metrics = calculatePlanMetrics(state.params, selectedL1, state.outlineChoices);
  const m = state.metrics;

  if ($('pageSubSummary')) {
    $('pageSubSummary').textContent = `${state.params.mallName} · 已锚定 L1×${selectedL1.length} + L2×${hitL2.length} · 基准 ${m.baseGmv}万 GMV · 投流 ROI 1:${m.estAdRoi}`;
  }

  const outlineSchema = getOutlineSchema(state.params);
  const rowsHtml = outlineSchema
    .map((item) => {
      const citeId = item.citePrefix ? hitL2.find((c) => c.id.startsWith(item.citePrefix))?.id : null;
      const isOpen = state.openPopoverKey === item.key;

      let currentSummary = '';
      if (item.type === 'radio') {
        const picked = item.options.find((o) => o.val === state.outlineChoices[item.key]) || item.options[0];
        currentSummary = picked.label;
      } else {
        const vals = state.outlineChoices[item.key] || [];
        const pickedOpts = item.options.filter((o) => vals.includes(o.val));
        currentSummary = pickedOpts.length > 0 ? pickedOpts.map((o) => o.label).join(' · ') : '未挂载额外 SOP';
      }

      const popoverOptionsHtml = item.options
        .map((o) => {
          const isSelected =
            item.type === 'radio'
              ? state.outlineChoices[item.key] === o.val
              : (state.outlineChoices[item.key] || []).includes(o.val);
          return `
            <div class="pop-option ${isSelected ? 'selected' : ''}" data-pop-key="${item.key}" data-pop-type="${item.type}" data-pop-val="${o.val}">
              <input type="${item.type === 'radio' ? 'radio' : 'checkbox'}" ${isSelected ? 'checked' : ''} style="margin-top:3px;accent-color:#18181b;" />
              <div>
                <div class="pop-opt-title">${escapeHtml(o.label)}</div>
                <div class="pop-opt-desc">${escapeHtml(o.desc)}</div>
              </div>
            </div>`;
        })
        .join('');

      return `
        <div class="decision-row ${isOpen ? 'is-open' : ''}" data-row-pop="${item.key}">
          <div class="decision-code">${item.tag} · ${item.type === 'radio' ? 'SINGLE' : 'MULTI'}</div>
          <div>
            <div class="decision-title">${escapeHtml(item.title)} ${renderCiteChip(citeId)}</div>
            <div class="decision-sub">${escapeHtml(item.subtitle)}</div>
          </div>
          <div>
            <span class="decision-picked-pill">${escapeHtml(currentSummary)}</span>
          </div>
          <div class="popover-anchor">
            <button type="button" class="btn btn-sm">${isOpen ? '收起' : '切换'} ${ICONS.chevronDown}</button>
            <div class="visitly-popover ${isOpen ? 'open' : ''}">
              <div class="pop-head">
                <span class="pop-title">${item.tag} · ${escapeHtml(item.title)}</span>
                <span class="tag tag-neutral">${item.type === 'radio' ? '单选即生效' : '可多选'}</span>
              </div>
              ${popoverOptionsHtml}
              <div class="pop-foot">
                <button type="button" class="btn btn-ink btn-sm" data-close-pop="1">确认并收起</button>
              </div>
            </div>
          </div>
        </div>`;
    })
    .join('');

  const l2CardsHtml = cb.triggered
    ? `<div style="padding:14px 16px;"><div class="callout callout-rose" style="margin:0;"><strong>60% 语义阈值熔断已生效：</strong>${escapeHtml(cb.reason)}</div></div>`
    : `<div class="rag-grid-2">
        ${hitL2
          .map(
            (c) => `
          <div class="rag-card selected" data-open-cite="${escapeHtml(c.id)}">
            <div class="rag-card-top">
              <div class="rag-card-title">${c.isUserUploaded ? '[NEW] ' : ''}${escapeHtml(c.chunkTitle)}</div>
              <span class="tag tag-ink num-tabular">${c.scores.rerankScore}%</span>
            </div>
            <div style="font-size:11.5px;color:var(--text-tertiary);margin-top:4px;">${escapeHtml(c.docCategory)} · 点击右侧核验原文</div>
            <div class="score-row">
              <span>META <b>${c.scores.metaScore}</b></span>
              <span>BM25 <b>${c.scores.bm25Score}</b></span>
              <span>VEC <b>${c.scores.vectorScore}</b></span>
            </div>
          </div>`
          )
          .join('')}
      </div>`;

  const l1CardsHtml = `
    <div class="rag-grid-2">
      ${res.topL1Cases
        .map((c) => {
          const checked = state.selectedL1Ids.has(c.id);
          return `
          <div class="rag-card ${checked ? 'selected' : ''}" data-case-id="${escapeHtml(c.id)}">
            <div class="rag-card-top">
              <input type="checkbox" style="margin-top:3px;accent-color:#18181b;" ${checked ? 'checked' : ''} />
              <div class="rag-card-title">${escapeHtml(c.title)}</div>
              <span class="tag ${checked ? 'tag-ink' : 'tag-neutral'} num-tabular">${c.scores.rerankScore}%</span>
            </div>
            <div style="display:flex;gap:12px;margin-top:5px;font-size:11.5px;color:var(--text-tertiary);" class="num-tabular">
              <span>预算 <strong>${c.budgetWan}万</strong></span>
              <span>GMV <strong>${c.actualGmvWan}万</strong></span>
              <span>投流ROI <strong>1:${c.adRoi}</strong></span>
            </div>
            <div class="score-row">
              <span>META <b>${c.scores.metaScore}</b></span>
              <span>BM25 <b>${c.scores.bm25Score}</b></span>
              <span>VEC <b>${c.scores.vectorScore}</b></span>
            </div>
          </div>`;
        })
        .join('')}
    </div>`;

  $('paneStep2').innerHTML = `
    ${cb && cb.triggered ? `<div class="callout callout-rose" style="margin-bottom:14px;"><strong>RAG 60% 阈值熔断降级：</strong>${escapeHtml(cb.reason)}</div>` : ''}

    <!-- 2.1 策略大纲矩阵卡片 -->
    <div class="grid-frame">
      <div class="frame-meta-bar">
        <div class="frame-meta-left">OUTLINE MATRIX · CLICK ANY ROW TO CONFIGURE</div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button id="btnBackStep1" class="btn btn-sm">${ICONS.arrowLeft} 返回参数</button>
          <button id="btnGoStep3" class="btn btn-ink btn-sm">生成终版云文档 ›</button>
        </div>
      </div>

      <div class="metric-band num-tabular">
        <div class="metric-cell">
          <div class="metric-k">Budget · 全案预算</div>
          <div class="metric-v">${m.totalBudget} 万</div>
          <div class="metric-sub">贴补 ${m.subsidyBudget}万 / 投流 ${m.adBudget}万</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">Base GMV · 基准目标</div>
          <div class="metric-v">${m.baseGmv} 万</div>
          <div class="metric-sub">保底 ${m.floorGmv}万 · 冲刺 ${m.sprintGmv}万</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">Ad ROI / GPM</div>
          <div class="metric-v">1:${m.estAdRoi}</div>
          <div class="metric-sub">综合 1:${m.overallRoi} · GPM ¥${m.estGpm}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-k">Redeemed · 净核销</div>
          <div class="metric-v">${m.estRedeemedGmv} 万</div>
          <div class="metric-sub">核销率 ${m.estRedemptionRatePct}% · UV ¥${m.estUvValue}</div>
        </div>
      </div>

      <div>${rowsHtml}</div>
    </div>

    <!-- 2.2 双层 RAG 召回核验卡片 -->
    <div class="grid-frame">
      <div class="frame-meta-bar">
        <div class="frame-meta-left">HYBRID SEARCH + RERANK VERIFICATION</div>
        <div class="seg-group">
          <button type="button" id="s2TabL2" class="seg-btn ${state.activeRagTab === 'L2' ? 'active' : ''}">L2 租户私有 SOP (${hitL2.length})</button>
          <button type="button" id="s2TabL1" class="seg-btn ${state.activeRagTab === 'L1' ? 'active' : ''}">L1 公共标杆 (${selectedL1.length}/${res.topL1Cases.length})</button>
        </div>
      </div>
      <div style="display:${state.activeRagTab === 'L2' ? 'block' : 'none'};">${l2CardsHtml}</div>
      <div style="display:${state.activeRagTab === 'L1' ? 'block' : 'none'};">${l1CardsHtml}</div>
    </div>
  `;

  $('paneStep2').querySelectorAll('[data-row-pop]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.visitly-popover') || e.target.closest('[data-cite-id]')) return;
      e.stopPropagation();
      const key = row.getAttribute('data-row-pop');
      state.openPopoverKey = state.openPopoverKey === key ? null : key;
      renderStep2();
    });
  });

  $('paneStep2').querySelectorAll('[data-close-pop]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.openPopoverKey = null;
      renderStep2();
    });
  });

  $('paneStep2').querySelectorAll('[data-pop-key]').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = opt.getAttribute('data-pop-key');
      const type = opt.getAttribute('data-pop-type');
      const val = opt.getAttribute('data-pop-val');
      if (type === 'radio') {
        state.outlineChoices[key] = val;
        state.openPopoverKey = null;
      } else {
        const list = state.outlineChoices[key] || [];
        state.outlineChoices[key] = list.includes(val) ? list.filter((v) => v !== val) : [...list, val];
      }
      invalidatePlan();
      renderStep2();
    });
  });

  $('s2TabL2').addEventListener('click', () => {
    state.activeRagTab = 'L2';
    renderStep2();
  });
  $('s2TabL1').addEventListener('click', () => {
    state.activeRagTab = 'L1';
    renderStep2();
  });
  $('paneStep2').querySelectorAll('[data-open-cite]').forEach((el) => {
    el.addEventListener('click', () => openCitationDrawer(el.getAttribute('data-open-cite')));
  });
  $('paneStep2').querySelectorAll('[data-case-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-case-id');
      if (state.selectedL1Ids.has(id)) {
        if (state.selectedL1Ids.size <= 1) return showToast('请至少锚定 1 份 L1 标杆案例');
        state.selectedL1Ids.delete(id);
      } else {
        state.selectedL1Ids.add(id);
      }
      invalidatePlan();
      renderStep2();
    });
  });
  $('paneStep2').querySelectorAll('[data-cite-id]').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      openCitationDrawer(chip.getAttribute('data-cite-id'));
    });
  });
  $('btnBackStep1').addEventListener('click', () => {
    updateStep1Matrix();
    goToStep(1);
  });
  $('btnGoStep3').addEventListener('click', triggerGenerateStep3);

  if (scrollContainer && state.currentStep === 2) {
    scrollContainer.scrollTop = prevScrollTop;
  }
}

/**
 * 渲染 STEP 3：瑞士网格风极简云文档终版
 */
function renderStep3() {
  const m = state.metrics;
  const p = state.plan;
  const cb = state.ragResult?.circuitBreaker;
  if (!m || !p) return;

  if ($('pageSubSummary')) {
    $('pageSubSummary').textContent = `${p.modeLabel} · 创建于 ${p.generatedAt} · 租户隔离 beichen-dl`;
  }

  $('paneStep3').innerHTML = `
    <div class="no-print" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
      <div style="display:flex;gap:8px;">
        <button id="btnBackStep2" class="btn btn-sm">${ICONS.arrowLeft} 返回大纲拍板</button>
        <button id="btnResetStep1" class="btn btn-sm">调整参数与预算</button>
      </div>
      <div style="display:flex;gap:8px;">
        <button id="s3CopyMd" class="btn btn-sm">${ICONS.copy} 复制 Markdown</button>
        <button id="s3ExportWord" class="btn btn-sm">${ICONS.fileText} 导出 Word</button>
        <button id="s3ExportPdf" class="btn btn-ink btn-sm">${ICONS.download} 导出 PDF</button>
      </div>
    </div>

    ${cb && cb.triggered ? `<div class="callout callout-rose no-print"><strong>RAG 60% 阈值熔断降级提示：</strong>${escapeHtml(cb.reason)}</div>` : ''}
    ${p.llmError ? `<div class="callout callout-amber no-print"><strong>大模型 API 降级提示：</strong>${escapeHtml(p.llmError)}</div>` : ''}

    <article class="doc-sheet">
      <h1 class="doc-h1">${escapeHtml(p.summary.headline)}</h1>
      <div class="doc-meta-line">
        <span class="tag tag-ink">${escapeHtml(p.modeLabel)}</span>
        <span>CREATED ${escapeHtml(p.generatedAt)}</span>
        <span>·</span>
        <span>TENANT: BEICHEN-DL</span>
        <span>·</span>
        <span>点击切片编号可在右侧展开溯源核验</span>
      </div>

      <div class="callout callout-sage">
        <div style="font-weight:700;margin-bottom:4px;">一页纸核心摘要（Executive Summary）</div>
        <div>${escapeHtml(p.summary.oneLiner)}</div>
      </div>

      <div class="grid-frame" style="margin:16px 0;">
        <div class="metric-band num-tabular" style="border-bottom:none;">
          <div class="metric-cell">
            <div class="metric-k">全案预算池</div>
            <div class="metric-v">${m.totalBudget} 万</div>
            <div class="metric-sub">贴补 ${m.subsidyBudget}万 / 投流 ${m.adBudget}万</div>
          </div>
          <div class="metric-cell">
            <div class="metric-k">基准目标 GMV</div>
            <div class="metric-v">${m.baseGmv} 万</div>
            <div class="metric-sub">保底 ${m.floorGmv}万 · 冲刺 ${m.sprintGmv}万</div>
          </div>
          <div class="metric-cell">
            <div class="metric-k">商业化投流 ROI</div>
            <div class="metric-v">1:${m.estAdRoi}</div>
            <div class="metric-sub">综合 1:${m.overallRoi} · GPM ¥${m.estGpm}</div>
          </div>
          <div class="metric-cell">
            <div class="metric-k">预估净核销 GMV</div>
            <div class="metric-v">${m.estRedeemedGmv} 万</div>
            <div class="metric-sub">核销率 ${m.estRedemptionRatePct}% · AOV ¥${m.avgAov}</div>
          </div>
        </div>
      </div>

      <ul class="bullet-list" style="margin-bottom:8px;">
        ${p.summary.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
      </ul>

      <h2 class="doc-h2"><span class="tag tag-neutral mono">01</span> GMV 目标拆解与商业化预算配比</h2>
      <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">
        ${escapeHtml(p.gmvStrategy.rationale)}
        ${(p.gmvStrategy.citations || []).map((id) => renderCiteChip(id)).join('')}
      </p>

      <h3 class="doc-h3">1.1 全案预算池拆分明细（总计 ${m.totalBudget} 万元）</h3>
      <table class="data-table num-tabular">
        <thead><tr><th>预算科目</th><th style="width:68px;">占比</th><th style="width:86px;">金额(万)</th><th>核心用途与控本逻辑</th></tr></thead>
        <tbody>
          ${m.budgetBreakdown.map((b) => `<tr><td><strong>${escapeHtml(b.item)}</strong></td><td>${b.ratioPct}%</td><td><strong>${b.amountWan}</strong></td><td>${escapeHtml(b.purpose)}</td></tr>`).join('')}
        </tbody>
      </table>

      <h3 class="doc-h3">1.2 四维流量渠道 GMV 拆解（加总严格等于 ${m.baseGmv} 万元）</h3>
      <div class="channel-mini-list num-tabular" style="margin-bottom:14px;">
        ${m.channels
          .map(
            (c) => `
          <div class="channel-mini-row">
            <div class="channel-mini-top">
              <span><strong>${escapeHtml(c.name)}</strong> <span style="color:var(--text-muted);font-size:11.5px;">· ${escapeHtml(c.tactic)}</span></span>
              <span><strong>${c.gmvWan} 万</strong> (${c.sharePct}%)</span>
            </div>
            <div class="mini-track"><div class="mini-fill" style="width:${c.sharePct}%;"></div></div>
          </div>`
          )
          .join('')}
      </div>

      <h3 class="doc-h3">1.3 大促三阶段执行节奏</h3>
      <ul class="bullet-list">
        ${p.gmvStrategy.pacing.map((item) => `<li>${escapeHtml(item.text)}${renderCiteChip(item.citeId)}</li>`).join('')}
      </ul>

      <h2 class="doc-h2"><span class="tag tag-neutral mono">02</span> 货盘排品矩阵与价盘控价机制</h2>
      <table class="data-table num-tabular">
        <thead><tr><th>通用代金券梯度</th><th>货盘角色</th><th style="width:96px;">面价差(商场贴)</th><th style="width:90px;">净核销发券量</th><th>核销与限购规则</th></tr></thead>
        <tbody>
          ${p.merchandising.coreVouchers
            .map(
              (v) => `<tr>
                <td><strong>${escapeHtml(v.name)}</strong></td>
                <td>${escapeHtml(v.role)}</td>
                <td>¥${v.unitSubsidy} <span style="color:var(--text-muted);">(¥${v.mallUnitCost})</span></td>
                <td><strong>${v.maxIssueCount} 张</strong><div style="font-size:11px;color:var(--text-muted);">约${v.estGmvContributionWan}万</div></td>
                <td>${escapeHtml(v.rule)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div class="callout" style="margin:8px 0 10px;">${escapeHtml(p.merchandising.coSubsidyNote)}</div>
      <p style="font-size:12.5px;color:var(--text-secondary);"><strong>主推磁石品牌：</strong>${escapeHtml(p.merchandising.keyBrands)}</p>

      <div class="callout callout-amber">
        <div style="font-weight:700;margin-bottom:5px;">${escapeHtml(p.merchandising.luxuryIsolation.title)} ${renderCiteChip(p.merchandising.luxuryIsolation.citeId)}</div>
        <div style="margin-bottom:5px;"><strong>不参与全场直降黑名单：</strong>${escapeHtml(p.merchandising.luxuryIsolation.blacklist)}</div>
        <ul class="bullet-list">
          ${p.merchandising.luxuryIsolation.measures.map((mItem) => `<li>${escapeHtml(mItem)}</li>`).join('')}
        </ul>
      </div>

      <h2 class="doc-h2"><span class="tag tag-neutral mono">03</span> L1 公共脱敏标杆对标佐证</h2>
      <p style="font-size:12.5px;color:var(--text-secondary);margin-bottom:8px;">${escapeHtml(p.benchmark.summary)}</p>
      <table class="data-table num-tabular">
        <thead><tr><th>对标标杆</th><th style="width:76px;">来源</th><th style="width:60px;">预算</th><th style="width:68px;">GMV</th><th style="width:66px;">投流ROI</th><th style="width:56px;">核销率</th><th>可复用打法</th></tr></thead>
        <tbody>
          ${p.benchmark.takeaways
            .map(
              (t) => `<tr>
                <td><strong>${escapeHtml(t.title)}</strong></td>
                <td>${escapeHtml(t.sourceType)}</td>
                <td>${t.budgetWan}万</td>
                <td><strong>${t.actualGmvWan}万</strong></td>
                <td>1:${t.adRoi}</td>
                <td>${t.redemptionRatePct}%</td>
                <td>${escapeHtml(t.keyLearn)}</td>
              </tr>`
            )
            .join('')}
          <tr style="background:var(--bg-subtle);">
            <td><strong>本次规划：${escapeHtml(state.params.mallName)}（${escapeHtml(getNodeDisplayName(state.params.node))}）</strong></td>
            <td><strong>当前方案</strong></td>
            <td><strong>${m.totalBudget}万</strong></td>
            <td><strong>${m.baseGmv}万</strong></td>
            <td><strong>1:${m.estAdRoi}</strong></td>
            <td><strong>${m.estRedemptionRatePct}%</strong></td>
            <td><strong>双层 RAG + 5 维大纲拍板 + 代码锁账</strong></td>
          </tr>
        </tbody>
      </table>

      <h2 class="doc-h2"><span class="tag tag-neutral mono">04</span> 核销内控风控预案与复盘 KPI 看板</h2>
      ${p.riskAndReview.risks
        .map(
          (r) => `
        <div class="callout callout-rose" style="margin:8px 0;">
          <div style="font-weight:700;margin-bottom:3px;">${escapeHtml(r.risk)} ${renderCiteChip(r.citeId)}</div>
          <div><strong>触发阈值：</strong>${escapeHtml(r.trigger)}</div>
          <div style="margin-top:2px;"><strong>应急与稽核 SOP：</strong>${escapeHtml(r.action)}</div>
        </div>`
        )
        .join('')}

      <h3 class="doc-h3">4.1 大促复盘核心考核看板</h3>
      <table class="data-table num-tabular">
        <thead><tr><th>核心复盘 KPI</th><th>验收目标 / 熔断红线</th><th style="width:130px;">责任 Owner</th></tr></thead>
        <tbody>
          ${p.riskAndReview.reviewKpis.map((k) => `<tr><td><strong>${escapeHtml(k.metric)}</strong></td><td>${escapeHtml(k.target)}</td><td>${escapeHtml(k.owner)}</td></tr>`).join('')}
        </tbody>
      </table>
    </article>
  `;

  $('btnBackStep2').addEventListener('click', () => {
    renderStep2();
    goToStep(2);
  });
  $('btnResetStep1').addEventListener('click', () => {
    updateStep1Matrix();
    goToStep(1);
  });
  $('s3CopyMd').addEventListener('click', async () => {
    const md = buildPlanMarkdown(state.params, state.metrics, state.plan);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(md);
      } else {
        throw new Error('fallback');
      }
      showToast('已复制飞书兼容 Markdown 文本');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = md;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('已复制飞书兼容 Markdown 文本');
      } catch {
        showToast('复制失败，请使用 Word/PDF 导出');
      }
    }
  });
  $('s3ExportWord').addEventListener('click', () => {
    exportToWord(state.params, state.metrics, state.plan);
    showToast('正在下载 Word (.doc) 全案');
  });
  $('s3ExportPdf').addEventListener('click', () => exportToPdf());
  $('paneStep3').querySelectorAll('[data-cite-id]').forEach((chip) => {
    chip.addEventListener('click', () => openCitationDrawer(chip.getAttribute('data-cite-id')));
  });
}

async function triggerGenerateStep3() {
  if (state.isGenerating) return;
  state.isGenerating = true;
  const overlay = $('genOverlay');
  const setStage = (n) => {
    [$('genStage1'), $('genStage2'), $('genStage3')].forEach((el, idx) => {
      if (!el) return;
      el.classList.remove('active', 'done');
      if (idx + 1 < n) el.classList.add('done');
      else if (idx + 1 === n) el.classList.add('active');
    });
  };
  if (overlay) {
    setStage(1);
    overlay.classList.add('open');
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    if (!state.ragResult) runRagRetrieval(true);
    const selectedL1 = getSelectedL1Cases();
    const hitL2 = state.ragResult ? state.ragResult.topL2Chunks : [];
    const cb = state.ragResult ? state.ragResult.circuitBreaker : null;
    await wait(140);
    setStage(2);
    state.metrics = calculatePlanMetrics(state.params, selectedL1, state.outlineChoices);
    await wait(140);
    setStage(3);
    state.plan = await generateFullPlan(
      state.params,
      state.metrics,
      selectedL1,
      hitL2,
      cb,
      state.outlineChoices,
      state.llmConfig
    );
    renderStep3();
    goToStep(3);
    showToast(state.plan.llmError ? '大模型 API 异常，已自动降级演示引擎' : '终版 KA 全案云文档已生成');
  } finally {
    if (overlay) overlay.classList.remove('open');
    state.isGenerating = false;
  }
}

function updateLlmStatusUI() {
  const dot = $('llmStatusDot');
  const txt = $('llmStatusText');
  if (!dot || !txt) return;
  if (state.llmConfig && state.llmConfig.apiKey && state.llmConfig.apiKey.trim()) {
    dot.className = 'live-dot ink';
    txt.textContent = `LLM · ${state.llmConfig.model.toUpperCase()} · BEICHEN-DL`;
  } else {
    dot.className = 'live-dot';
    txt.textContent = 'DEMO · BEICHEN-DL · 0 HALLUCINATION';
  }
}

function openAllCasesModal(filterQuery = '') {
  if (!state.ragResult) runRagRetrieval(true);
  const q = (filterQuery || '').trim().toLowerCase();
  const l2All = getAllL2Chunks();
  const l2 = q ? l2All.filter((c) => (c.chunkTitle + c.content + c.docCategory).toLowerCase().includes(q)) : l2All;
  const l1All = state.ragResult?.allL1Cases || [];
  const l1 = q ? l1All.filter((c) => (c.title + c.node + c.winningStrategy).toLowerCase().includes(q)) : l1All;
  const hasUploaded = l2All.some((c) => c.isUserUploaded);

  $('allCasesBody').innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <div style="font-size:13px;font-weight:600;">L2 租户私有 SOP 库（beichen-dl，匹配 ${l2.length}/${l2All.length} 条）</div>
      ${hasUploaded ? `<button id="btnClearUploadedL2" class="btn btn-sm">清空自定义入库切片</button>` : ''}
    </div>
    <table class="data-table" style="margin-bottom:18px;">
      <thead><tr><th>ID</th><th>分类</th><th>切片标题与红线摘要</th></tr></thead>
      <tbody>
        ${l2.map((c) => `<tr><td class="mono"><strong>${escapeHtml(c.id)}</strong></td><td>${escapeHtml(c.docCategory)}</td><td><strong>${escapeHtml(c.chunkTitle)}</strong><div style="font-size:11.5px;color:var(--text-tertiary);margin-top:2px;">${escapeHtml(c.content.slice(0, 100))}...</div></td></tr>`).join('') || '<tr><td colspan="3" style="color:var(--text-muted);">无匹配私有切片</td></tr>'}
      </tbody>
    </table>

    <div style="font-size:13px;font-weight:600;margin-bottom:8px;">L1 公共脱敏标杆库（匹配 ${l1.length}/${l1All.length} 份）</div>
    <table class="data-table num-tabular">
      <thead><tr><th>脱敏标杆</th><th>节点</th><th>预算</th><th>GMV</th><th>投流ROI</th><th>Rerank</th></tr></thead>
      <tbody>
        ${l1.map((c) => `<tr><td><strong>${escapeHtml(c.title)}</strong></td><td>${escapeHtml(getNodeDisplayName(c.node))}</td><td>${c.budgetWan}万</td><td><strong>${c.actualGmvWan}万</strong></td><td>1:${c.adRoi}</td><td class="mono">${c.scores.rerankScore}%</td></tr>`).join('') || '<tr><td colspan="6" style="color:var(--text-muted);">无匹配标杆</td></tr>'}
      </tbody>
    </table>`;
  if (hasUploaded && $('btnClearUploadedL2')) {
    $('btnClearUploadedL2').addEventListener('click', () => {
      clearUploadedL2Chunks();
      invalidatePlan();
      runRagRetrieval(false);
      if (state.currentStep === 2) renderStep2();
      else updateStep1Matrix();
      openAllCasesModal(filterQuery);
      showToast('已清空自定义入库切片');
    });
  }
  $('modalCases').classList.add('open');
}

function applyPreset(node, budgetWan, region, toastText) {
  state.params.node = node;
  state.params.budgetWan = budgetWan;
  state.params.region = region;
  if ($('selectNode')) $('selectNode').value = node;
  if ($('headerQuickNode')) $('headerQuickNode').value = node;
  if ($('selectRegion')) $('selectRegion').value = region;
  if ($('rangeBudget')) $('rangeBudget').value = budgetWan;
  syncWeatherModuleByContext();
  invalidatePlan();
  runRagRetrieval(true);
  updateBudgetLegends();
  if (state.currentStep === 2) renderStep2();
  if (state.currentStep === 3) triggerGenerateStep3();
  showToast(toastText);
}

function init() {
  document.addEventListener('click', () => {
    if (state.openPopoverKey) {
      state.openPopoverKey = null;
      if (state.currentStep === 2) renderStep2();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      $('sidebarSearchInput')?.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (state.openPopoverKey) {
        state.openPopoverKey = null;
        if (state.currentStep === 2) renderStep2();
      }
      $('drawerCitationBackdrop')?.classList.remove('open');
      $('drawerDesensitizeBackdrop')?.classList.remove('open');
      $('modalCases')?.classList.remove('open');
      $('modalLlm')?.classList.remove('open');
    }
  });

  // 侧栏搜索框：回车直达知识库筛选或快捷节点
  $('sidebarSearchInput')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const val = e.target.value.trim();
    if (!val) return;
    if (val.includes('双11')) applyPreset('双11巅峰场', 28, '东北-大连', '已切换至：双11 · 心动大牌日（28万）');
    else if (val.includes('五一') || val.includes('春')) applyPreset('五一春季焕新', 12, '华东-杭州', '已切换至：五一春季焕新（12万）');
    else openAllCasesModal(val);
  });

  $('btnToggleSidebar')?.addEventListener('click', () => $('leftSidebar')?.classList.toggle('collapsed'));

  // 侧栏导航
  $('navStep1')?.addEventListener('click', () => {
    updateStep1Matrix();
    goToStep(1);
  });
  $('navStep2')?.addEventListener('click', () => {
    runRagRetrieval(false);
    renderStep2();
    goToStep(2);
  });
  $('navStep3')?.addEventListener('click', () => {
    if (state.plan) goToStep(3);
    else {
      runRagRetrieval(false);
      triggerGenerateStep3();
    }
  });

  // 顶栏上下文主按钮
  $('btnPrimaryFlow')?.addEventListener('click', () => {
    if (state.currentStep === 1) {
      runRagRetrieval(true);
      renderStep2();
      goToStep(2);
    } else if (state.currentStep === 2) {
      triggerGenerateStep3();
    } else {
      exportToPdf();
    }
  });

  // 预算快速步进 < 20万 >
  $('btnBudgetMinus')?.addEventListener('click', () => {
    state.params.budgetWan = Math.max(5, Number(state.params.budgetWan) - 2);
    if ($('rangeBudget')) $('rangeBudget').value = state.params.budgetWan;
    invalidatePlan();
    updateBudgetLegends();
    if (state.currentStep === 2) renderStep2();
  });
  $('btnBudgetPlus')?.addEventListener('click', () => {
    state.params.budgetWan = Math.min(60, Number(state.params.budgetWan) + 2);
    if ($('rangeBudget')) $('rangeBudget').value = state.params.budgetWan;
    invalidatePlan();
    updateBudgetLegends();
    if (state.currentStep === 2) renderStep2();
  });

  // GMV / 综合ROI 切换
  $('chartModeGmv')?.addEventListener('click', () => {
    state.chartMode = 'gmv';
    $('chartModeGmv').classList.add('active');
    $('chartModeRoi')?.classList.remove('active');
    updateStep1Matrix();
  });
  $('chartModeRoi')?.addEventListener('click', () => {
    state.chartMode = 'roi';
    $('chartModeRoi').classList.add('active');
    $('chartModeGmv')?.classList.remove('active');
    updateStep1Matrix();
  });

  // 知识库与脱敏入口
  $('drawerL2')?.addEventListener('click', () => openAllCasesModal());
  $('drawerL1')?.addEventListener('click', () => openAllCasesModal());
  $('wsHeaderBtn')?.addEventListener('click', () => openAllCasesModal());
  $('profileTenantBtn')?.addEventListener('click', () => openAllCasesModal());
  $('btnOpenKbFromCard')?.addEventListener('click', () => openAllCasesModal());
  $('drawerDesensitize')?.addEventListener('click', () => $('drawerDesensitizeBackdrop').classList.add('open'));
  $('btnOpenDesensitize')?.addEventListener('click', () => $('drawerDesensitizeBackdrop').classList.add('open'));

  // 快捷预设
  $('drawerPresetWinter')?.addEventListener('click', () => applyPreset('年前羽绒服大促', 20, '东北-大连', '已切换至：年货节 · 羽绒服 BigDay（20万）'));
  $('drawerPresetD11')?.addEventListener('click', () => applyPreset('双11巅峰场', 28, '东北-大连', '已切换至：双11 · 心动大牌日（28万）'));
  $('drawerPresetMay')?.addEventListener('click', () => applyPreset('五一春季焕新', 12, '华东-杭州', '已切换至：华东杭州 · 五一春季焕新（12万）'));

  // Step 1 参数监听
  $('inputMallName')?.addEventListener('input', (e) => {
    state.params.mallName = e.target.value;
    invalidatePlan();
    updateStep1Matrix();
  });
  $('selectRegion')?.addEventListener('change', (e) => {
    state.params.region = e.target.value;
    syncWeatherModuleByContext();
    state.ragResult = null;
    invalidatePlan();
    updateStep1Matrix();
  });
  const onNodeChange = (val) => {
    state.params.node = val;
    if ($('selectNode')) $('selectNode').value = val;
    if ($('headerQuickNode')) $('headerQuickNode').value = val;
    syncWeatherModuleByContext();
    state.ragResult = null;
    invalidatePlan();
    updateStep1Matrix();
    if (state.currentStep === 2) {
      runRagRetrieval(true);
      renderStep2();
    }
  };
  $('selectNode')?.addEventListener('change', (e) => onNodeChange(e.target.value));
  $('headerQuickNode')?.addEventListener('change', (e) => onNodeChange(e.target.value));

  $('rangeBudget')?.addEventListener('input', (e) => {
    state.params.budgetWan = Number(e.target.value);
    invalidatePlan();
    updateBudgetLegends();
  });
  $('rangeSubsidy')?.addEventListener('input', (e) => {
    state.params.subsidyRatioPct = Number(e.target.value);
    invalidatePlan();
    updateBudgetLegends();
  });

  // 一体化双段分流滑杆：支持鼠标/触摸丝滑拖拽、点击直达与键盘微调
  const splitTrack = $('splitSliderTrack');
  if (splitTrack) {
    const applySplitFromClientX = (clientX) => {
      const rect = splitTrack.getBoundingClientRect();
      if (!rect.width) return;
      const rawPct = ((clientX - rect.left) / rect.width) * 100;
      const snapped = Math.round(rawPct / 5) * 5;
      const clamped = Math.min(80, Math.max(30, snapped));
      if (clamped !== Number(state.params.subsidyRatioPct)) {
        state.params.subsidyRatioPct = clamped;
        invalidatePlan();
        updateBudgetLegends();
      }
    };

    let isDraggingSplit = false;
    splitTrack.addEventListener('pointerdown', (e) => {
      isDraggingSplit = true;
      splitTrack.classList.add('dragging');
      splitTrack.setPointerCapture?.(e.pointerId);
      applySplitFromClientX(e.clientX);
    });
    splitTrack.addEventListener('pointermove', (e) => {
      if (!isDraggingSplit) return;
      applySplitFromClientX(e.clientX);
    });
    const endDrag = () => {
      if (!isDraggingSplit) return;
      isDraggingSplit = false;
      splitTrack.classList.remove('dragging');
    };
    splitTrack.addEventListener('pointerup', endDrag);
    splitTrack.addEventListener('pointercancel', endDrag);
    splitTrack.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        state.params.subsidyRatioPct = Math.max(30, Number(state.params.subsidyRatioPct) - 5);
        invalidatePlan();
        updateBudgetLegends();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        state.params.subsidyRatioPct = Math.min(80, Number(state.params.subsidyRatioPct) + 5);
        invalidatePlan();
        updateBudgetLegends();
      }
    });
  }

  document.querySelectorAll('[data-snap-ratio]').forEach((el) => {
    el.addEventListener('click', () => {
      state.params.subsidyRatioPct = Number(el.getAttribute('data-snap-ratio'));
      invalidatePlan();
      updateBudgetLegends();
    });
  });
  $('inputCustomNote')?.addEventListener('input', (e) => {
    state.params.customNote = e.target.value;
    state.ragResult = null;
    invalidatePlan();
    updateStep1Matrix();
  });

  $('constraintChips')?.querySelectorAll('.soft-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('active');
      const val = chip.getAttribute('data-val');
      const isActive = chip.classList.contains('active');
      if (isActive) {
        if (!state.params.constraints.includes(val)) state.params.constraints.push(val);
      } else {
        state.params.constraints = state.params.constraints.filter((v) => v !== val);
      }
      if (val === '防范高奢破价（如Coach不参券）') state.outlineChoices.luxuryMode = isActive ? 'pos_dark_subsidy' : 'basic_notice';
      if (val === '防店员线下核销套补') state.outlineChoices.antiFraudLevel = isActive ? 'strict_4layer' : 'standard_check';
      state.ragResult = null;
      invalidatePlan();
      updateStep1Matrix();
    });
  });

  document.querySelectorAll('[data-snap-budget]').forEach((el) => {
    el.addEventListener('click', () => {
      state.params.budgetWan = Number(el.getAttribute('data-snap-budget'));
      invalidatePlan();
      updateBudgetLegends();
    });
  });

  $('btnTestBreaker')?.addEventListener('click', () => {
    const isTesting = $('inputCustomNote').value.includes('火锅店开业');
    if (isTesting) {
      $('inputCustomNote').value = '';
      state.params.customNote = '';
      showToast('已清空库外词，恢复正常奥莱大促检索');
    } else {
      $('inputCustomNote').value = '火锅店开业大酬宾直播';
      state.params.customNote = $('inputCustomNote').value;
      showToast('已触发 60% 语义阈值熔断（上方状态条已切换为虚线砖红预警）');
    }
    state.ragResult = null;
    invalidatePlan();
    updateStep1Matrix();
  });

  $('btnGoStep2')?.addEventListener('click', () => {
    runRagRetrieval(true);
    renderStep2();
    goToStep(2);
  });

  // 抽屉关闭
  $('closeDrawerCitation')?.addEventListener('click', () => $('drawerCitationBackdrop').classList.remove('open'));
  $('drawerCitationBackdrop')?.addEventListener('click', (e) => {
    if (e.target === $('drawerCitationBackdrop')) $('drawerCitationBackdrop').classList.remove('open');
  });
  $('closeDrawerDesensitize')?.addEventListener('click', () => $('drawerDesensitizeBackdrop').classList.remove('open'));
  $('drawerDesensitizeBackdrop')?.addEventListener('click', (e) => {
    if (e.target === $('drawerDesensitizeBackdrop')) $('drawerDesensitizeBackdrop').classList.remove('open');
  });

  // 三层脱敏入库
  $('rawDesensitizeInput').value = RAW_DESENSITIZE_SAMPLE;
  $('btnFillRawSample')?.addEventListener('click', () => {
    $('rawDesensitizeInput').value = RAW_DESENSITIZE_SAMPLE;
    $('desensitizeResultArea').style.display = 'none';
    $('btnCommitChunk').disabled = true;
  });
  $('btnRunDesensitize')?.addEventListener('click', () => {
    const raw = $('rawDesensitizeInput').value.trim();
    if (!raw) return showToast('请先输入原始草稿');
    const { desensitizedText, logs, newChunk } = runThreeLayerDesensitization(raw, '运营新增复盘/内控规范', state.params.node);
    state.pendingNewChunk = newChunk;
    $('pipelineStepsBox').innerHTML = logs
      .map((l) => `<div class="pipe-step"><div class="pipe-step-title">${escapeHtml(l.layer)}</div><div>${escapeHtml(l.status)}</div></div>`)
      .join('');
    $('desensitizedChunkPreview').textContent = `【Chunk ID: ${newChunk.id} ｜ tenant_id: ${newChunk.tenantId} ｜ 适用节点: ${newChunk.nodeTags.join(' / ')}】\n\n${desensitizedText}`;
    $('desensitizeResultArea').style.display = 'block';
    $('btnCommitChunk').disabled = false;
    showToast('三层脱敏清洗完成');
  });
  $('btnCommitChunk')?.addEventListener('click', () => {
    if (!state.pendingNewChunk) return;
    commitChunkToL2(state.pendingNewChunk);
    const id = state.pendingNewChunk.id;
    state.pendingNewChunk = null;
    $('btnCommitChunk').disabled = true;
    $('drawerDesensitizeBackdrop').classList.remove('open');
    invalidatePlan();
    runRagRetrieval(false);
    if (state.currentStep === 2) renderStep2();
    else updateStep1Matrix();
    showToast(`切片 ${id} 已持久化写入 L2 私有库`);
  });

  // 弹窗
  $('closeModalCases')?.addEventListener('click', () => $('modalCases').classList.remove('open'));
  const openLlmModal = () => {
    $('llmBaseUrl').value = state.llmConfig.baseUrl || '';
    $('llmModel').value = state.llmConfig.model || '';
    $('llmApiKey').value = state.llmConfig.apiKey || '';
    $('modalLlm').classList.add('open');
  };
  $('drawerLlmConfig')?.addEventListener('click', openLlmModal);
  $('llmStatusPill')?.addEventListener('click', openLlmModal);
  $('btnTopApiKey')?.addEventListener('click', openLlmModal);
  $('closeModalLlm')?.addEventListener('click', () => $('modalLlm').classList.remove('open'));
  $('modalLlm')?.querySelectorAll('[data-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const p = chip.getAttribute('data-preset');
      if (p === 'deepseek') {
        $('llmBaseUrl').value = 'https://api.deepseek.com/v1';
        $('llmModel').value = 'deepseek-chat';
      } else if (p === 'doubao') {
        $('llmBaseUrl').value = 'https://ark.cn-beijing.volces.com/api/v3';
        $('llmModel').value = 'ep-2025xxxx-xxxxx';
        showToast('火山方舟需将 Model 替换为控制台推理接入点 ID (ep-...)');
      } else {
        $('llmBaseUrl').value = 'https://api.openai.com/v1';
        $('llmModel').value = 'gpt-4o-mini';
      }
    });
  });
  $('btnSaveLlm')?.addEventListener('click', () => {
    state.llmConfig = {
      baseUrl: $('llmBaseUrl').value.trim(),
      model: $('llmModel').value.trim(),
      apiKey: $('llmApiKey').value.trim()
    };
    try {
      localStorage.setItem('liveplan_llm_meta', JSON.stringify({ baseUrl: state.llmConfig.baseUrl, model: state.llmConfig.model }));
      if (state.llmConfig.apiKey) sessionStorage.setItem('liveplan_llm_apikey', state.llmConfig.apiKey);
      else sessionStorage.removeItem('liveplan_llm_apikey');
    } catch {
      // 忽略
    }
    invalidatePlan();
    updateLlmStatusUI();
    $('modalLlm').classList.remove('open');
    showToast(state.llmConfig.apiKey ? '已切至真实大模型模式（Key 仅存当前会话）' : '已切回演示模式');
  });
  $('btnClearLlm')?.addEventListener('click', () => {
    state.llmConfig.apiKey = '';
    try {
      sessionStorage.removeItem('liveplan_llm_apikey');
    } catch {
      // 忽略
    }
    invalidatePlan();
    updateLlmStatusUI();
    $('modalLlm').classList.remove('open');
    showToast('已切回演示模式');
  });

  if ($('drawerL2Count')) $('drawerL2Count').textContent = getAllL2Chunks().length;
  updateLlmStatusUI();
  updateBudgetLegends();
  goToStep(1);
}

init();
