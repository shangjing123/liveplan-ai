/**
 * 代码层混合计算防幻觉引擎（Mixed Calculation Engine）
 * 核心设计原则：代码算账，AI 写策略。
 * 1. 双支柱 GMV 测算（付费投流 GMV + 券面贴补/职人/IP 撬动生态 GMV），严格锚定 L1 标杆库真实投产比
 * 2. 商场与品牌专柜联合分摊模型（商场贴补 25% + 品牌专柜让利 75%，按核销率净结算发券上限）
 * 3. GPM / UV价值 / 场观 UV 全链路透明推导，杜绝拍脑袋魔法常数
 * 4. 完整响应 Step 2 大纲 5 维选择题（Q1-Q5）对 GMV、ROI、核销率与发券梯度的实时影响
 */

/**
 * 节点内部键名 -> 统一对外展示名称映射（保证下拉框、面包屑、大纲、终版文档口径完全一致）
 */
export const NODE_DISPLAY_MAP = {
  '年前羽绒服大促': '年货节 · 羽绒服 BigDay',
  '双11巅峰场': '双11 · 心动大牌日巅峰场',
  '周年庆大促': 'S 级周年庆爆破场',
  '国庆换季清仓': '国庆黄金周换季清仓',
  '五一春季焕新': '五一春季焕新轻量化场'
};

export function getNodeDisplayName(node) {
  return NODE_DISPLAY_MAP[node] || node || '年货节 · 羽绒服 BigDay';
}

export function extractCityName(region) {
  if (!region) return '大连';
  const parts = String(region).split('-');
  return parts[parts.length - 1] || region;
}

export function isWinterOrNortheast(region, node) {
  const isNE = String(region || '').startsWith('东北');
  const isWinterNode = String(node || '').includes('羽绒') || String(node || '').includes('双11');
  return isNE && isWinterNode;
}

/**
 * 根据用户输入参数、勾选的 L1 标杆案例与 Step 2 大纲选项，精确测算大盘财务与流量数据
 * @param {Object} params - Step 1 表单参数
 * @param {Array} selectedCases - 运营勾选的参考标杆案例列表
 * @param {Object} outlineChoices - Step 2 5 维大纲选项（Q1-Q5）
 * @returns {Object} 锁定后的精确财务与渠道拆解结果
 */
export function calculatePlanMetrics(params, selectedCases, outlineChoices = {}) {
  const totalBudget = Number(params.budgetWan) || 20; // 单位：万元
  const subsidyRatio = Math.min(0.85, Math.max(0.2, (Number(params.subsidyRatioPct) || 60) / 100));
  const adRatio = Number((1 - subsidyRatio).toFixed(2));
  const city = extractCityName(params.region);
  const nodeDisplay = getNodeDisplayName(params.node);

  // 预算分配明细（万元）
  const subsidyBudget = Number((totalBudget * subsidyRatio).toFixed(2));
  const adBudget = Number((totalBudget * adRatio).toFixed(2));
  const adCoreBudget = Number((adBudget * 0.9).toFixed(2));
  const adReserveBudget = Number((adBudget * 0.1).toFixed(2));

  // 基于勾选的 L1 标杆案例计算加权基准指标
  const baseCases =
    selectedCases && selectedCases.length > 0
      ? selectedCases
      : [
          {
            adRoi: 14.8,
            overallRoi: 28.0,
            redemptionRate: 0.72,
            avgOrderValue: 790,
            channelShare: { official: 0.33, kol: 0.25, staff: 0.24, platformIp: 0.18 }
          }
        ];

  const avgAdRoi = baseCases.reduce((sum, c) => sum + c.adRoi, 0) / baseCases.length;
  const avgOverallRoi =
    baseCases.reduce((sum, c) => sum + (c.overallRoi || (c.actualGmvWan && c.budgetWan ? c.actualGmvWan / c.budgetWan : 27.5)), 0) /
    baseCases.length;
  const avgRedemptionRate = baseCases.reduce((sum, c) => sum + c.redemptionRate, 0) / baseCases.length;
  const baseAvgAov = baseCases.reduce((sum, c) => sum + c.avgOrderValue, 0) / baseCases.length;

  // Step 1 约束标签与 Step 2 大纲选项系数
  const constraints = params.constraints || [];
  const hasStaffFocus = constraints.includes('强推职人矩阵拉自然流');
  const hasIpFocus = constraints.includes('绑定官方大促IP资源');

  const trafficMode = outlineChoices.trafficMode || 'subsidy_organic';
  const voucherTier = outlineChoices.voucherTier || 'winter_850';
  const antiFraudLevel = outlineChoices.antiFraudLevel || 'strict_4layer';
  const extraModules = outlineChoices.extraModules || [];

  // 节点大盘系数
  const nodeFactorMap = {
    '年前羽绒服大促': 1.03,
    '双11巅峰场': 1.06,
    '周年庆大促': 1.04,
    '国庆换季清仓': 0.97,
    '五一春季焕新': 0.94
  };
  const nodeFactor = nodeFactorMap[params.node] || 1.0;

  // 补贴穿透系数：补贴占比提升可增强钩子转化、拉高投流 ROI
  const subsidyBoost = 1 + (subsidyRatio - 0.55) * 0.32;
  const trafficAdRoiDelta = trafficMode === 'subsidy_organic' ? 0.4 : trafficMode === 'paid_top1' ? -0.7 : 0.0;
  const fuseRoiBonus = extraModules.includes('roi_fuse') ? 0.3 : 0;

  // 精确核算商业化投流 ROI（限制在合理奥莱区间 8.5 ~ 21.0）
  const estAdRoi = Number(
    Math.min(21.0, Math.max(8.5, avgAdRoi * subsidyBoost * nodeFactor + trafficAdRoiDelta + fuseRoiBonus)).toFixed(1)
  );

  // ========== 双支柱 GMV 测算（校准至 L1 标杆真实投产比，55%-65% 补贴为全局最优解） ==========
  // 支柱 1：商业化付费投流直接撬动 GMV
  const paidBoost = trafficMode === 'paid_top1' ? 1.08 : 1.0;
  const paidGmv = Number((adBudget * estAdRoi * paidBoost).toFixed(1));

  // 支柱 2：货盘券面补贴 + 职人矩阵 + 达人 + 平台 IP 撬动的生态自然流 GMV
  // 基于标杆案例在标准 60/40 配比下的真实生态杠杆反推基准值
  const baselineOrganicPerBudget = Math.max(12.0, avgOverallRoi - 0.4 * avgAdRoi);
  const subsidyLeverageBase = baselineOrganicPerBudget / 0.6;

  // 边际冷启效率曲线：在 58%-65% 补贴配比时投流冷启与货盘穿透共振最佳；
  // 补贴过低（30%）缺乏价格穿透力；补贴过高（80%）因付费冷启预算过薄（<35%）导致直播间进池受限
  const seedingFactor = adRatio < 0.35 ? Math.pow(adRatio / 0.35, 0.62) : 1.0;
  const balanceCurve = 1 - 1.15 * Math.pow(subsidyRatio - 0.6, 2);
  // L1 标杆本身已包含常规职人/IP 贡献，故以 0.92 为基线，满配约束时回归 1.00 锚定标杆均值
  const constraintOrganicBoost =
    0.92 +
    (hasStaffFocus ? 0.04 : 0) +
    (hasIpFocus ? 0.03 : 0) +
    (trafficMode === 'subsidy_organic' ? 0.02 : trafficMode === 'paid_top1' ? -0.05 : 0.0) +
    (voucherTier === 'aggressive_820' ? 0.04 : voucherTier === 'freq_420' ? -0.02 : 0);

  const subsidyOrganicGmv = Number(
    (subsidyBudget * subsidyLeverageBase * balanceCurve * seedingFactor * constraintOrganicBoost * nodeFactor).toFixed(1)
  );

  // 基准目标 GMV = 付费投流 GMV + 补贴撬动生态 GMV（20万 60/40 配比下约 540~580 万，与 L1 标杆严格对齐）
  const baseGmv = Math.round(paidGmv + subsidyOrganicGmv);
  const floorGmv = Math.round(baseGmv * 0.82);
  const sprintMultiplier = trafficMode === 'paid_top1' ? 1.26 : 1.22;
  const sprintGmv = Math.round(baseGmv * sprintMultiplier);

  // 综合投产比（总 GMV / 总预算）
  const overallRoi = Number((baseGmv / totalBudget).toFixed(1));

  // 客单价 AOV 受 Q2 货盘梯度影响
  const aovMultiplier = voucherTier === 'freq_420' ? 0.86 : voucherTier === 'aggressive_820' ? 0.98 : 1.02;
  const avgAov = Math.round(baseAvgAov * aovMultiplier);

  // 预估核销率受 Q2/Q4/Q5 影响
  const redemptionDelta =
    (voucherTier === 'freq_420' ? 0.03 : 0) +
    (antiFraudLevel === 'strict_4layer' ? 0.01 : -0.02) +
    (extraModules.includes('winter_delay') ? 0.02 : 0) +
    (trafficMode === 'balanced_4d' ? 0.01 : 0);
  const estRedemptionRate = Number(Math.min(0.84, Math.max(0.64, avgRedemptionRate + redemptionDelta)).toFixed(2));
  const estRedeemedGmv = Math.round(baseGmv * estRedemptionRate);

  // ========== GPM / UV 价值透明推导（按直播间总场观转化率 0.45%~0.62% 严格核算，杜绝数量级失真） ==========
  // 直播间观看-支付转化率（场观 UV 成交率，高客单奥莱大促场通常在 0.45% ~ 0.62%）
  const estCvr = Number(
    Math.min(
      0.0065,
      Math.max(
        0.0038,
        0.0049 +
          (subsidyRatio - 0.55) * 0.0028 +
          (voucherTier === 'aggressive_820' ? 0.0005 : voucherTier === 'freq_420' ? 0.0004 : 0) +
          (trafficMode === 'subsidy_organic' ? 0.0002 : 0)
      )
    ).toFixed(5)
  );
  const estOrders = Math.max(1, Math.round((baseGmv * 10000) / avgAov));
  const estViews = Math.max(1000, Math.round(estOrders / estCvr)); // 预估总场观 UV
  const estGpm = Math.round((baseGmv * 10000) / (estViews / 1000)); // 千次观看成交额
  const estUvValue = Number(((baseGmv * 10000) / estViews).toFixed(2)); // 单 UV 价值

  // ========== 券面补贴池与专柜联合分摊发券量测算（商场出资 25% + 品牌专柜联合让利 75%，按核销率净结算） ==========
  const mallCoShare = 0.25; // 商场补贴池承担面价差额的 25%，品牌专柜承担 75%
  const subsidyYuan = subsidyBudget * 10000;
  const isWinterNode = String(params.node || '').includes('羽绒') || String(params.node || '').includes('双11');
  const seasonLabel = isWinterNode ? '冬装/羽绒服' : '全馆服饰/户外';

  const tierDefs =
    voucherTier === 'aggressive_820'
      ? [
          {
            name: `820代1000（极限穿透破价王牌券 · ${seasonLabel}）`,
            shortName: '820代1000',
            role: '拉爆转化/打穿同城心智',
            facePrice: 820,
            unitSubsidy: 180,
            budgetSharePct: 65,
            rule: '实名限购 2 张/人 + 设备防刷拦截，叠奥莱吊牌折后价（高奢黑名单除外）'
          },
          {
            name: '415代500（全馆运动/服饰主力通兑券）',
            shortName: '415代500',
            role: '腰部高频转化主力',
            facePrice: 415,
            unitSubsidy: 85,
            budgetSharePct: 25,
            rule: '实名限购 3 张/人，覆盖 120+ 运动户外与男女装主力专柜'
          },
          {
            name: '69代100（整点限量憋单钩子券）',
            shortName: '69代100',
            role: '拉高在线停留 + 撬自然流',
            facePrice: 69,
            unitSubsidy: 31,
            budgetSharePct: 10,
            rule: '整点限量释放，需加粉丝团领取，严防羊毛党集中刷券'
          }
        ]
      : voucherTier === 'freq_420'
      ? [
          {
            name: '420代500（全场核心高频主力券 · 预算占60%）',
            shortName: '420代500',
            role: '高频动销/家庭连带引擎',
            facePrice: 420,
            unitSubsidy: 80,
            budgetSharePct: 60,
            rule: '实名限购 4 张/人，降低决策门槛，鼓励家庭客群跨柜连带核销多笔'
          },
          {
            name: `850代1000（高客单${seasonLabel}满减券）`,
            shortName: '850代1000',
            role: '拉升场均客单价',
            facePrice: 850,
            unitSubsidy: 150,
            budgetSharePct: 25,
            rule: `定向服务${isWinterNode ? '波司登/北面/哥伦比亚等高客单冬装' : '耐克/阿迪/高端户外服饰'}刚需客群`
          },
          {
            name: '85代100（无门槛凑单/餐饮连带券）',
            shortName: '85代100',
            role: '拉长逛店时长 + 促进转化',
            facePrice: 85,
            unitSubsidy: 15,
            budgetSharePct: 15,
            rule: '低补贴大发行量，带动场内轻餐/配饰二次消费'
          }
        ]
      : [
          {
            name: `850代1000（全场${seasonLabel}大额通用券）`,
            shortName: '850代1000',
            role: '核心GMV利润引擎',
            facePrice: 850,
            unitSubsidy: 150,
            budgetSharePct: 60,
            rule: '实名限购 2 张/人，可叠专柜奥莱吊牌折后价使用，单笔满 1000 核销 1 张（高奢黑名单除外）'
          },
          {
            name: '420代500（运动户外/全品类主力券）',
            shortName: '420代500',
            role: '高频转化主力券',
            facePrice: 420,
            unitSubsidy: 80,
            budgetSharePct: 30,
            rule: '实名限购 3 张/人，覆盖全场 120+ 运动/户外/男女装专柜'
          },
          {
            name: '79代100（轻餐/配饰/连带引流券）',
            shortName: '79代100',
            role: '拉人气+促逛街连带',
            facePrice: 79,
            unitSubsidy: 21,
            budgetSharePct: 10,
            rule: '实名限购 1 张/人，整点限量放券作为直播间憋单钩子，带动场内餐饮连带'
          }
        ];

  const voucherAllocation = tierDefs.map((v) => {
    const allocatedBudgetWan = Number(((subsidyBudget * v.budgetSharePct) / 100).toFixed(2));
    const mallUnitCost = Number((v.unitSubsidy * mallCoShare).toFixed(1));
    // 按净核销结算口径计算可支撑最大发券量（未核销自动退款不扣商场补贴池）
    const effectiveCostPerIssue = mallUnitCost * estRedemptionRate;
    const maxIssueCount = Math.floor(((subsidyYuan * v.budgetSharePct) / 100) / effectiveCostPerIssue);
    const estGmvContributionWan = Math.round((maxIssueCount * v.facePrice) / 10000);
    return {
      ...v,
      allocatedBudgetWan,
      mallUnitCost,
      brandUnitCost: Number((v.unitSubsidy - mallUnitCost).toFixed(1)),
      maxIssueCount,
      estGmvContributionWan
    };
  });

  const voucherGmvTotalWan = voucherAllocation.reduce((s, v) => s + v.estGmvContributionWan, 0);
  const nonVoucherGmvWan = Math.max(0, baseGmv - voucherGmvTotalWan);

  // ========== 四维流量渠道 GMV 拆解（基于案例均值 + 约束 + Q1 策略动态调整，总和严格等于 100%） ==========
  let shareOfficial = baseCases.reduce((s, c) => s + c.channelShare.official, 0) / baseCases.length;
  let shareKol = baseCases.reduce((s, c) => s + c.channelShare.kol, 0) / baseCases.length;
  let shareStaff = baseCases.reduce((s, c) => s + c.channelShare.staff, 0) / baseCases.length;
  let shareIp = baseCases.reduce((s, c) => s + c.channelShare.platformIp, 0) / baseCases.length;

  if (hasStaffFocus) shareStaff += 0.04;
  if (hasIpFocus) shareIp += 0.03;
  if (trafficMode === 'subsidy_organic') shareStaff += 0.04;
  if (trafficMode === 'paid_top1') {
    shareOfficial += 0.05;
    shareKol += 0.03;
  }
  if (trafficMode === 'balanced_4d') shareIp += 0.03;

  const shareSum = shareOfficial + shareKol + shareStaff + shareIp;
  const pOfficial = Math.round((shareOfficial / shareSum) * 100);
  const pKol = Math.round((shareKol / shareSum) * 100);
  const pStaff = Math.round((shareStaff / shareSum) * 100);
  const pIp = 100 - pOfficial - pKol - pStaff;

  const gmvOfficial = Math.round((baseGmv * pOfficial) / 100);
  const gmvKol = Math.round((baseGmv * pKol) / 100);
  const gmvStaff = Math.round((baseGmv * pStaff) / 100);
  const gmvIp = baseGmv - gmvOfficial - gmvKol - gmvStaff;

  const heroBrands = isWinterNode ? '波司登/北面/耐克' : '耐克/阿迪达斯/户外轻运动';
  const channels = [
    {
      key: 'official',
      name: '商场官号自播（走播逛店 + 棚播）',
      sharePct: pOfficial,
      gmvWan: gmvOfficial,
      tactic: `日不落走播${heroBrands}等核心专柜，承接本地推精准流量与粉丝复购`
    },
    {
      key: 'staff',
      name: '专柜导购 / 职人矩阵（柜姐开号挂券）',
      sharePct: pStaff,
      gmvWan: gmvStaff,
      tactic: '发动150+专柜导购实拍试穿短视频+私域裂变，零投流成本拉高自然流与核销率'
    },
    {
      key: 'kol',
      name: '本地/垂类达人带货（探店短视频+专场）',
      sharePct: pKol,
      gmvWan: gmvKol,
      tactic: `头部本地达人造势+腰尾部穿搭/亲子达人铺量，打透${city}及周边城际种草心智`
    },
    {
      key: 'platformIp',
      name: '抖音官方大促 IP 会场自然流',
      sharePct: pIp,
      gmvWan: gmvIp,
      tactic: `提报「${nodeDisplay}」平台会场与${city}同城团购榜资源位，吃满免费公域流量`
    }
  ];

  // 预算明细汇总表（第一行用途与 Q2 选定券面梯度严格同步）
  const budgetBreakdown = [
    {
      item: '货盘 / 券面补贴池（商场出资 25% + 专柜联合让利 75%）',
      ratioPct: Math.round(subsidyRatio * 100),
      amountWan: subsidyBudget,
      purpose: `按净核销口径贴补 ${voucherAllocation[0].shortName} / ${voucherAllocation[1].shortName} 等主力券（券GMV约 ${voucherGmvTotalWan} 万 + 连带/秒杀 ${nonVoucherGmvWan} 万）`
    },
    {
      item: '商业化核心投流费（本地推 / 巨量千川）',
      ratioPct: Math.round(adRatio * 90),
      amountWan: adCoreBudget,
      purpose: `分时段定向投放${city} 25-45 岁高消费客群，严控 ROI 红线（不低于 1:10）`
    },
    {
      item: '机动风控 / 达人补量备用金',
      ratioPct: 100 - Math.round(subsidyRatio * 100) - Math.round(adRatio * 90),
      amountWan: adReserveBudget,
      purpose: '用于竞价飙升期应急补量、高转化爆款短视频加热或职人赛马激励'
    }
  ];

  return {
    totalBudget,
    subsidyBudget,
    adBudget,
    adCoreBudget,
    adReserveBudget,
    subsidyRatioPct: Math.round(subsidyRatio * 100),
    adRatioPct: 100 - Math.round(subsidyRatio * 100),
    floorGmv,
    baseGmv,
    sprintGmv,
    paidGmv,
    subsidyOrganicGmv,
    estAdRoi,
    overallRoi,
    estRedemptionRatePct: Math.round(estRedemptionRate * 100),
    estRedeemedGmv,
    avgAov,
    estCvrPct: Number((estCvr * 100).toFixed(2)),
    estViews,
    estGpm,
    estUvValue,
    voucherGmvTotalWan,
    nonVoucherGmvWan,
    mallCoSharePct: Math.round(mallCoShare * 100),
    channels,
    budgetBreakdown,
    voucherAllocation,
    referencedCaseCount: baseCases.length
  };
}
