/**
 * 双模式 AI 全案生成引擎（大纲 5 维选择题定制驱动 + 双层 RAG 溯源 + 代码防幻觉锁定）
 * 所有财务数字、发券上限、预算用途均严格复用 calculator.js 单一真源，并按战区/季节动态适配文案。
 */

import { getNodeDisplayName, extractCityName, isWinterOrNortheast } from './calculator.js?v=20261213b';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 根据用户在「Step 2：大纲定制选择题」的拍板选项，生成高度定制化的 5 大提案模块
 */
function buildCustomizedPlan(params, metrics, selectedL1Cases, hitL2Chunks, circuitBreaker, choices) {
  const mallName = params.mallName || '大连北辰奥特莱斯';
  const node = params.node || '年前羽绒服大促';
  const nodeDisplay = getNodeDisplayName(node);
  const city = extractCityName(params.region);
  const isWinterNode = node.includes('羽绒') || node.includes('双11');
  const isColdNE = isWinterOrNortheast(params.region, node);
  const isFused = circuitBreaker && circuitBreaker.triggered;

  const findL2 = (prefix) => (hitL2Chunks || []).find((c) => c.id.startsWith(prefix));
  const l2Luxury = findL2('L2-DOC-01');
  const l2AntiFraud = findL2('L2-DOC-02');
  const l2AdSop = findL2('L2-DOC-03');
  const l2Staff = findL2('L2-DOC-04');
  const l2Winter = findL2('L2-DOC-05');
  const l2Uploaded = (hitL2Chunks || []).find((c) => c.isUserUploaded);

  const heroCategoryText = isWinterNode ? '羽绒服/冬装吊牌折上折' : '运动户外/全馆服饰吊牌折上折';

  // 1. 流量策略文案根据选择题 trafficMode + 战区城市动态定制
  const trafficStrategyMap = {
    subsidy_organic: {
      tag: '重券面贴补 + 职人矩阵冷启撬动免费自然流',
      rationale: `采用「高补贴降买量」打法：将 ${metrics.subsidyBudget} 万（${metrics.subsidyRatioPct}%）重注券面补贴池（商场出资 ${metrics.mallCoSharePct}% + 专柜联合让利 ${100 - metrics.mallCoSharePct}%），用强穿透面价拉升直播间 CVR 至 ${metrics.estCvrPct}%（预估 GPM ¥${metrics.estGpm}），同时激活 150+ 柜姐职人号跑出高占比零成本自然流，将本地推/千川 ROI 锚定在 1:${metrics.estAdRoi}。`
    },
    paid_top1: {
      tag: `本地推/千川强投抢占${city}同城团购榜 TOP1`,
      rationale: `采用「商业化强投冲榜」打法：开播前 2 小时集中释放本地推/巨量千川预算（总投流池 ${metrics.adBudget} 万），配合走播实测${heroCategoryText}画面，强冲${city}同城团购热销榜 TOP1，吃满榜单免费公域推荐流，冲刺 ${metrics.sprintGmv} 万 GMV（预估 GPM ¥${metrics.estGpm}）。`
    },
    balanced_4d: {
      tag: '官号走播 + 本地达人 + 职人矩阵 + 平台 S 级 IP 四维协同',
      rationale: `采用「四维流量均衡共振」打法：官号日不落走播承接精准转化、${city}本地达人短视频铺量破圈、专柜职人矩阵锁客促核销、挂靠平台大促 S 级会场拿公域加权，四端合力实现综合投产比 1:${metrics.overallRoi}（预估场观 ${Math.round(metrics.estViews / 10000)} 万 UV）。`
    }
  };
  const trafficCfg = trafficStrategyMap[choices.trafficMode] || trafficStrategyMap.subsidy_organic;

  // 2. 货盘券面梯度严格复用 calculator.js 单一真源（杜绝前后端/模块间口径不一致）
  const coreVouchers = metrics.voucherAllocation;

  // 3. 高奢控价隔离策略根据选择题 luxuryMode 定制
  const luxuryMeasuresMap = {
    pos_dark_subsidy: [
      '前置透明公示：商详页首屏红字置顶 + 直播间贴片常驻不适用轻奢名单，源头压降误买退单。',
      'POS 端底层屏蔽：收银系统自动拦截 9 家轻奢专柜对线上通用券的核销权限，杜绝柜员误核销导致品牌总部罚款。',
      '不破明面价“暗补”方案：线下正价/奥莱价购轻奢满 3000 元，凭小票至服务台领 200 元商场非奢品/餐饮电子礼金或双倍 VIP 积分，兼顾品牌调性与跨业态连带。'
    ],
    vip_closed_day: [
      '严格隔离线上直降券池，不触碰 C牌/M牌 全球价格红线。',
      '独立 VIP 闭店答谢日导流：凡直播间核销满 2000 元的消费者，自动获赠高奢区 VIP 闭店茶歇专享邀约函及品牌小样礼遇，用高净值服务替代明面降价。'
    ],
    basic_notice: [
      '商详页首屏置顶“不可用品牌 FAQ”，并配置主播标准防客诉口播话术。',
      '服务台配备误买极速秒退通道，保障大促整体 DSR 评分不受影响。'
    ]
  };

  // 4. 风险预案与内控（按战区/节点与选项动态组装）
  const risks = [];
  if (choices.antiFraudLevel === 'strict_4layer') {
    risks.push({
      risk: '内控红线一（最高级稽核）：严防专柜导购/店员私自囤券线下核销，套取商场高额补贴',
      citeId: l2AntiFraud?.id || null,
      trigger: '高补贴大额券核销期，出现员工关联手机号核销本柜券或非高峰时段扎堆核销',
      action:
        '启动四道强稽核防线：① 单实名/同设备限购 2 张；② 600+ 专柜导购手机号录入风控反查库，员工号核销本专柜券自动标红预警；③ 抖音核销单与商场 POS 同分钟段实付流水 100% 强制绑定；④ 赛前签署《反套补承诺函》，一经查实扣除当期全部补贴结算并取消职人赛马奖金。'
    });
  } else {
    risks.push({
      risk: '内控风控一（标准稽核）：防范黄牛代拍与专柜异常核销套补',
      citeId: l2AntiFraud?.id || null,
      trigger: '单专柜日核销笔数环比暴涨 300% 以上且客单分布异常',
      action: '开启实名限购 2 张/人，由商场营运稽核部每日 T+1 抽检核销单与 POS 收银小票匹配度，异常专柜延迟结算补贴。'
    });
  }

  if ((choices.extraModules || []).includes('roi_fuse')) {
    risks.push({
      risk: '投流风控二：本地推 / 巨量千川竞价飙升，实时投流 ROI 跌破 1:10 红线',
      citeId: l2AdSop?.id || null,
      trigger: '开播后任意连续 2 小时投流消耗超 1 万元且实时 ROI < 1:9.5',
      action: `触发 2 小时熔断止损：立即关停宽泛通投计划，收窄定向至${city} 25-45 岁高消费人群 + 周边 15km 核心商圈；切换高转化走播试穿画面 + 释放憋单钩子拉自然流，将机动备用金切往加热高转化职人爆款短视频。`
    });
  }

  if ((choices.extraModules || []).includes('winter_delay')) {
    risks.push({
      risk: isColdNE
        ? '履约风控三：东北严寒暴雪降温导致周末到店核销率低于进度'
        : `履约风控三：${city}极端天气或客流波动导致周末到店核销率低于进度`,
      citeId: isColdNE ? l2Winter?.id || null : null,
      trigger: isColdNE
        ? '开播后第 5 天累计核销率低于 35% 或气象台发布寒潮/暴雪预警'
        : '开播后第 5 天累计核销率低于 35% 或周末遇恶劣天气预警',
      action: isColdNE
        ? '提前 48 小时主动延长大额券有效期 7 天并短信/抖音私信触达；周末核销叠加“免费暖冬热饮 + 延长 4 小时免费停车”礼遇；服务台增设抖音团购快速核销与客诉秒退专窗。'
        : '提前 48 小时主动延长大额券有效期 7 天并抖音私信触达；周末核销叠加“免费饮品券 + 延长 4 小时免费停车”到店礼遇；服务台增设极速核销与客诉秒退专窗。'
    });
  }

  if ((choices.extraModules || []).includes('brand_signoff')) {
    risks.push({
      risk: '履约风控四：开播前专柜补贴分摊未确认导致临时退出/拒核销',
      citeId: null,
      trigger: 'D-5 货盘锁定节点前仍有核心专柜未完成结算分摊签核',
      action:
        '强制执行《开播前 5 天专柜书面签核清单》：未签字确认补贴分摊比例与核销履约条款的专柜，一律不得列入走播排期与详情页适用白名单。'
    });
  }

  // 节点节奏（按季节动态适配品类）
  const pacing = [
    {
      text: `D-7 ~ D-1 蓄水冷启期：激活 150+ 专柜导购职人号与${city}本地探店达人矩阵铺量短视频，按【实际核销 GMV】设职人赛马奖金，提前避开大促正日高 CPM 竞价。`,
      citeId: l2Staff?.id || null
    },
    {
      text: `D0 ~ D+1 巅峰爆发期：官号 14 小时日不落走播主力${isWinterNode ? '冬装/运动专柜' : '运动/户外/男女装专柜'}，配合「${trafficCfg.tag}」冲刺 ${metrics.sprintGmv} 万峰值 GMV。`,
      citeId: l2AdSop?.id || null
    },
    {
      text: `D+2 ~ D+14 长尾核销期：大额券有效期覆盖两个完整周末，确保全周期核销率 ≥ ${metrics.estRedemptionRatePct}%（预估净核销额 ${metrics.estRedeemedGmv} 万元）。`,
      citeId: isColdNE ? l2Winter?.id || null : null
    }
  ];

  if (l2Uploaded) {
    pacing.push({
      text: `【实时入库知识融合】已吸收经三层脱敏入库的私有规范：${l2Uploaded.content.slice(0, 80)}...`,
      citeId: l2Uploaded.id
    });
  }

  return {
    summary: {
      headline: `${mallName}「${nodeDisplay}」抖音生活服务 KA 全案规划书`,
      oneLiner: isFused
        ? `【RAG 60% 阈值熔断 · 公共通用规则降级】因 L2 私有库无高相关切片，已熔断防止胡乱拼凑，按行业通用规则测算：${metrics.totalBudget} 万全案预算冲刺 ${metrics.sprintGmv} 万 GMV（基准 ${metrics.baseGmv} 万，预估投流 ROI 1:${metrics.estAdRoi}，综合 ROI 1:${metrics.overallRoi}）。`
        : `基于【${trafficCfg.tag}】定制路线，全案预算池 ${metrics.totalBudget} 万（券面贴补 ${metrics.subsidyRatioPct}% / 商业化投流 ${metrics.adRatioPct}%），锚定 L1 脱敏标杆（${selectedL1Cases.length}份）与 L2 北辰私有 SOP（${hitL2Chunks.length}切片），冲刺 ${metrics.sprintGmv} 万 GMV（基准 ${metrics.baseGmv} 万，投流 ROI 1:${metrics.estAdRoi}，综合 ROI 1:${metrics.overallRoi}，预估核销 ${metrics.estRedeemedGmv} 万）。`,
      highlights: [
        `定制流量路线：${trafficCfg.tag}`,
        `定制货盘主力：${coreVouchers[0].name}（商场出资${metrics.mallCoSharePct}%+专柜联合分摊，按净核销口径最大可发 ${coreVouchers[0].maxIssueCount} 张）`,
        `合规内控双防线：高奢控价隔离（${choices.luxuryMode === 'pos_dark_subsidy' ? 'POS底层屏蔽+礼金暗补' : choices.luxuryMode === 'vip_closed_day' ? 'VIP闭店答谢日' : '前置公示+秒退'}）+ 店员线下防套补（${choices.antiFraudLevel === 'strict_4layer' ? '四道强稽核' : '标准抽检'}）`
      ]
    },
    gmvStrategy: {
      rationale: trafficCfg.rationale,
      citations: [l2AdSop?.id, l2Staff?.id].filter(Boolean),
      pacing
    },
    merchandising: {
      coreVouchers,
      coSubsidyNote: `商业闭环说明：券面补贴由商场贴补池承担 ${metrics.mallCoSharePct}% + 品牌专柜联合让利 ${100 - metrics.mallCoSharePct}%，且按实际核销净结算（未核销退单不扣池）。上述三档通用券预计贡献约 ${metrics.voucherGmvTotalWan} 万 GMV，叠加直播间爆款单品秒杀与到店非券连带消费约 ${metrics.nonVoucherGmvWan} 万，共同构成 ${metrics.baseGmv} 万基准目标。`,
      keyBrands: isWinterNode
        ? '核心磁石货盘品牌：波司登、The North Face（北面）、哥伦比亚、耐克、阿迪达斯、FILA 及主流女装冬装专柜（折上叠券高动销）。'
        : '核心磁石货盘品牌：耐克、阿迪达斯、斯凯奇、FILA、MLB、始祖鸟/户外露营及春夏轻运动专柜。',
      luxuryIsolation: {
        title: '国际高奢 / 轻奢防破价隔离方案（按大纲定制拍板）',
        citeId: l2Luxury?.id || null,
        blacklist: 'C牌/Coach、M牌/MK、T牌、B牌等共 9 家受总部全球控价协议约束专柜',
        measures: luxuryMeasuresMap[choices.luxuryMode] || luxuryMeasuresMap.pos_dark_subsidy
      }
    },
    benchmark: {
      summary: `以下核心转化与 ROI 系数均由确定性代码引擎锚定 L1 公共脱敏标杆库（${selectedL1Cases.length}份）加权测算，无拍脑袋估算：`,
      takeaways: selectedL1Cases.map((c) => ({
        id: c.id,
        title: c.title,
        sourceType: c.sourceType,
        budgetWan: c.budgetWan,
        actualGmvWan: c.actualGmvWan,
        adRoi: c.adRoi,
        redemptionRatePct: Math.round(c.redemptionRate * 100),
        keyLearn: c.winningStrategy
      }))
    },
    riskAndReview: {
      risks,
      reviewKpis: [
        { metric: '支付 GMV（保底 / 基准 / 冲刺）', target: `${metrics.floorGmv}万 / ${metrics.baseGmv}万 / ${metrics.sprintGmv}万`, owner: 'KA 商拓运营' },
        { metric: '商业化投流 ROI（本地推+千川）', target: `≥ 1:${metrics.estAdRoi}（熔断红线 1:10）`, owner: '商业化投流优化师' },
        { metric: '直播间效率（GPM / UV价值 / CVR）', target: `GPM ≥ ¥${metrics.estGpm} ｜ UV价值 ≥ ¥${metrics.estUvValue} ｜ CVR ≥ ${metrics.estCvrPct}%`, owner: '直播场控 / 运营' },
        { metric: '全周期核销率与净核销 GMV', target: `≥ ${metrics.estRedemptionRatePct}%（约 ${metrics.estRedeemedGmv} 万）`, owner: '商场营运部 + 商拓' },
        { metric: '职人矩阵零成本自然流占比', target: `≥ ${metrics.channels[1].sharePct}%（按实际核销结算激励）`, owner: '楼层主管 + 柜姐矩阵' },
        { metric: '合规内控双零红线', target: '高奢破价客诉 = 0 起 ｜ 导购线下私自套补 = 0 笔', owner: '商场营运稽核部' }
      ]
    },
    generatedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    llmError: null,
    modeLabel: isFused
      ? '⚠️ RAG 阈值熔断降级 + 确定性算账'
      : `双层 RAG（L1:${selectedL1Cases.length}份 + L2:${hitL2Chunks.length}切片）+ 大纲定制锁定`
  };
}

async function callRealLLM(llmConfig, systemPrompt, userPrompt) {
  const endpoint = llmConfig.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${llmConfig.apiKey}`
    },
    body: JSON.stringify({
      model: llmConfig.model || 'deepseek-chat',
      temperature: 0.35,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });
  if (!resp.ok) {
    let errText = `HTTP ${resp.status}`;
    try {
      const errJson = await resp.json();
      if (errJson?.error?.message) errText += `: ${errJson.error.message.slice(0, 60)}`;
    } catch {
      // 忽略非 JSON 错误体
    }
    throw new Error(errText);
  }
  const data = await resp.json();
  return data.choices?.[0]?.message?.content || '';
}

export async function generateFullPlan(params, metrics, selectedL1Cases, hitL2Chunks, circuitBreaker, choices, llmConfig) {
  const basePlan = buildCustomizedPlan(params, metrics, selectedL1Cases, hitL2Chunks, circuitBreaker, choices);

  if (llmConfig && llmConfig.apiKey && llmConfig.apiKey.trim()) {
    const systemPrompt = `你是字节跳动抖音生活服务资深 KA 商拓专家。请严格基于代码引擎锁定核算的 GMV/ROI 数字、双层 RAG 召回切片，以及运营在大纲选择题中拍板的定制策略，输出极具字节内部专业黑话感的 JSON 润色文案。严禁修改任何数字！输出格式：{"oneLiner":"一句话总纲","rationale":"GMV与投流补贴博弈分析(120字)"}`;
    const userPrompt = JSON.stringify({
      mallName: params.mallName,
      region: params.region,
      node: getNodeDisplayName(params.node),
      choices,
      lockedMetrics: {
        totalBudget: metrics.totalBudget,
        baseGmv: metrics.baseGmv,
        sprintGmv: metrics.sprintGmv,
        estAdRoi: metrics.estAdRoi,
        overallRoi: metrics.overallRoi,
        estGpm: metrics.estGpm
      }
    });
    try {
      const raw = await callRealLLM(llmConfig, systemPrompt, userPrompt);
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed.oneLiner) basePlan.summary.oneLiner = parsed.oneLiner;
        if (parsed.rationale) basePlan.gmvStrategy.rationale = parsed.rationale;
        basePlan.modeLabel = `真实大模型 (${llmConfig.model}) + 双层 RAG + 大纲定制锁定`;
      } else {
        throw new Error('模型未返回有效 JSON 格式');
      }
    } catch (e) {
      basePlan.llmError = `真实大模型调用失败（${e.message}，可能是 Key 无效、Endpoint ID 未填写或浏览器跨域 CORS 限制），已自动降级为内置确定性引擎生成。`;
      basePlan.modeLabel = `API异常已降级演示模式`;
    }
    return basePlan;
  }

  await sleep(350);
  return basePlan;
}
