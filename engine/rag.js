/**
 * 企业级双层 RAG 检索引擎 + 三层自动化脱敏切片入库模拟器
 * 核心亮点：
 * 1. 双层知识库隔离：L1 公共脱敏标杆库 vs L2 客户专属私有库（按 tenant_id 强制租户过滤）
 * 2. Hybrid Search + Rerank 打分拆解：元数据匹配分 + BM25 关键词分 + 语义向量分 -> 综合重排分
 * 3. Bad Case 相似度阈值熔断（< 60% 熔断）：基于域内词表重合度 + 库外意图检测动态熔断，不依赖死黑名单
 * 4. 三层自动化脱敏管道（Regex 掩码 -> 泛化 NER 实体替换 -> 数值比例保真扰动）+ localStorage 持久化
 */

import { L1_PUBLIC_CASES, L2_PRIVATE_CHUNKS, TENANT_INFO } from '../data/cases.js';

const STORAGE_KEY_L2 = 'liveplan_custom_l2_chunks_v1';

function loadPersistedL2Chunks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_L2);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePersistedL2Chunks(chunks) {
  try {
    const uploadedOnly = chunks.filter((c) => c.isUserUploaded);
    localStorage.setItem(STORAGE_KEY_L2, JSON.stringify(uploadedOnly));
  } catch {
    // 忽略无痕模式或存储配额异常
  }
}

// 运行时 L2 私有库（启动时合并持久化切片 + 内置 5 条核心租户 SOP）
const dynamicL2Chunks = [...loadPersistedL2Chunks(), ...L2_PRIVATE_CHUNKS];

// 明确非奥莱/商场零售直播领域的库外意图词（已移除“露营”，避免与五一户外露营案例冲突）
const OUT_OF_DOMAIN_HINTS = [
  '宠物', '相亲', '相声', '剧本杀', '房地产', '卖房', '买房',
  '汽车', '二手车', '医疗', '医美', '考研', '游戏', '火锅', '奶茶', '美甲', 'KTV', '洗浴'
];

// 奥莱/商场本地生活直播域内核心词表（用于真实计算 Query 域内相关性）
const IN_DOMAIN_VOCAB = [
  '奥莱', '奥特莱斯', '商场', '专柜', '百货', '零售', '服饰', '羽绒', '冬装', '春装', '运动', '户外', '鞋服',
  '高奢', '轻奢', '破价', '控价', '黑名单', 'coach', 'mk', '蔻驰', '波司登', '北面', '耐克', '阿迪', '哥伦比亚', 'fila',
  '直播', '走播', '棚播', '官号', '达人', '探店', '职人', '柜姐', '导购', '矩阵', '短视频', '挂券', 'poi',
  '投流', '本地推', '千川', 'roi', 'gmv', 'gpm', 'ctr', 'cvr', 'uv', 'aov', '客单', '熔断', '自然流', '冷启',
  '补贴', '贴补', '代金券', '通用券', '满减', '850', '420', '核销', '套补', 'pos', '稽核', '内控', '限购', '退单', 'dsr',
  '大促', '年货', '双11', '周年庆', '国庆', '五一', 'bigday', '心动大牌日', '暴雪', '严寒', '降温', '停车', '延期', '连带'
];

export function getAllL2Chunks() {
  return dynamicL2Chunks;
}

export function clearUploadedL2Chunks() {
  for (let i = dynamicL2Chunks.length - 1; i >= 0; i--) {
    if (dynamicL2Chunks[i].isUserUploaded) {
      dynamicL2Chunks.splice(i, 1);
    }
  }
  savePersistedL2Chunks(dynamicL2Chunks);
}

/**
 * 判断用户自定义补充诉求是否偏离奥莱直播业务域（支持任意库外词如“火锅店开业”“宠物相亲”）
 */
function detectOutOfDomainQuery(customNote) {
  const q = (customNote || '').trim().toLowerCase();
  if (!q) return { outOfDomain: false, triggerTerm: '' };

  // 1. 明确命中非本行业词
  const explicitHit = OUT_OF_DOMAIN_HINTS.find((w) => q.includes(w.toLowerCase()));
  if (explicitHit) {
    return { outOfDomain: true, triggerTerm: explicitHit };
  }

  // 2. 域内相关性检验：若输入长度 >= 3 且与所有域内词表和现有知识库关键词零重合，则视为库外冷门诉求
  if (q.length >= 3) {
    const hasDomainTerm = IN_DOMAIN_VOCAB.some((term) => q.includes(term));
    const hasChunkKeyword = dynamicL2Chunks.some((c) =>
      (c.keywords || []).some((kw) => kw.length >= 2 && q.includes(kw.toLowerCase()))
    );
    if (!hasDomainTerm && !hasChunkKeyword) {
      return { outOfDomain: true, triggerTerm: customNote.trim().slice(0, 14) };
    }
  }

  return { outOfDomain: false, triggerTerm: '' };
}

/**
 * 简易中英文分词与 BM25 风格关键词命中计算
 */
function calcKeywordScore(queryText, keywords = [], fallbackText = '') {
  const q = (queryText || '').toLowerCase();
  if (!q.trim()) return 78;
  let hits = 0;
  keywords.forEach((kw) => {
    if (kw && q.includes(kw.toLowerCase())) hits += 1;
  });
  const tokens = q.match(/[\u4e00-\u9fa5]{2,4}|[a-z0-9]+/g) || [];
  let tokenHits = 0;
  const corpus = (keywords.join(' ') + ' ' + fallbackText).toLowerCase();
  tokens.forEach((t) => {
    if (corpus.includes(t)) tokenHits += 1;
  });
  const base = 62 + Math.min(24, hits * 8) + Math.min(14, tokenHits * 4);
  return Math.min(98, base);
}

/**
 * 执行双层 Hybrid + Rerank 检索（带 60% 阈值熔断检测）
 */
export function retrieveDualLayerRAG(params, topKPublic = 3, topKPrivate = 4) {
  const targetBudget = Number(params.budgetWan) || 20;
  const targetNode = params.node || '年前羽绒服大促';
  const targetRegion = params.region || '东北-大连';
  const constraints = params.constraints || [];
  const customNote = (params.customNote || '').trim();
  const fullQuery = `${targetNode} ${targetRegion} ${constraints.join(' ')} ${customNote}`;

  // 动态域外意图检测（不再仅靠小黑名单，任意无关行业词均可真实触发 60% 熔断）
  const { outOfDomain: circuitBreakerTriggered, triggerTerm } = detectOutOfDomainQuery(customNote);

  // ========== 1. 检索 L1 公共脱敏标杆库 ==========
  const scoredL1 = L1_PUBLIC_CASES.map((item) => {
    let metaScore = 50;
    const matchReasons = [];
    if (item.node === targetNode) {
      metaScore += 30;
      matchReasons.push(`同节点:${item.node}`);
    } else if (
      (targetNode.includes('羽绒') && item.node.includes('双11')) ||
      (targetNode.includes('双11') && item.node.includes('羽绒'))
    ) {
      metaScore += 18;
      matchReasons.push('同冬季周期');
    }
    const regionPrefix = targetRegion.split('-')[0];
    if (regionPrefix && item.region.startsWith(regionPrefix)) {
      metaScore += 15;
      matchReasons.push(`同${regionPrefix}战区`);
    } else if (item.groupSystem.includes('北辰')) {
      metaScore += 12;
      matchReasons.push('同体系标杆');
    }
    const budgetDiff = Math.abs(item.budgetWan - targetBudget) / Math.max(targetBudget, 10);
    if (budgetDiff <= 0.35) {
      metaScore += 5;
      matchReasons.push(`同预算档位(${item.budgetWan}万)`);
    }
    metaScore = Math.min(99, metaScore);

    let bm25Score = calcKeywordScore(fullQuery, item.keywords, item.winningStrategy + item.pitfalls);
    let vectorScore = Math.min(98, Math.round(72 + 22 * Math.exp(-budgetDiff * 0.9) + (item.node === targetNode ? 6 : 0)));

    if (circuitBreakerTriggered) {
      bm25Score = Math.max(26, Math.round(bm25Score * 0.42));
      vectorScore = Math.max(34, Math.round(vectorScore * 0.5));
    }

    // Rerank 综合重排分 = 元数据 35% + BM25 25% + 语义向量 40%
    const rerankScore = Math.min(99, Math.round(metaScore * 0.35 + bm25Score * 0.25 + vectorScore * 0.4));

    return {
      ...item,
      scores: { metaScore, bm25Score, vectorScore, rerankScore },
      matchScore: rerankScore,
      matchReasons: matchReasons.slice(0, 3)
    };
  });

  scoredL1.sort((a, b) => b.matchScore - a.matchScore);

  // ========== 2. 检索 L2 客户专属私有库（tenant_id 强制租户隔离） ==========
  const tenantId = TENANT_INFO.tenantId;
  const scoredL2 = dynamicL2Chunks
    .filter((chunk) => chunk.tenantId === tenantId)
    .map((chunk) => {
      const nodeHit = (chunk.nodeTags || []).includes(targetNode);
      let metaScore = nodeHit ? 94 : 74;
      let bm25Score = calcKeywordScore(fullQuery, chunk.keywords, chunk.content);
      let vectorScore = nodeHit ? 91 : 78;

      // 新入库切片仅在未触发域外熔断（或明确命中用户补充词）时给予小幅新鲜度加权
      const customHitsChunk =
        customNote.length >= 2 &&
        (chunk.content.toLowerCase().includes(customNote.toLowerCase()) ||
          (chunk.keywords || []).some((kw) => kw.length >= 2 && customNote.toLowerCase().includes(kw.toLowerCase())));

      if (chunk.isUserUploaded && (!circuitBreakerTriggered || customHitsChunk)) {
        vectorScore = Math.min(98, vectorScore + 6);
      }

      // 域外熔断对所有未直接命中 Query 的 L2 切片统一生效（不再豁免已上传切片）
      if (circuitBreakerTriggered && !customHitsChunk) {
        metaScore = Math.min(metaScore, 52);
        bm25Score = 29;
        vectorScore = 41;
      }

      const rerankScore = Math.min(99, Math.round(metaScore * 0.3 + bm25Score * 0.3 + vectorScore * 0.4));
      return {
        ...chunk,
        scores: { metaScore, bm25Score, vectorScore, rerankScore },
        matchScore: rerankScore
      };
    });

  scoredL2.sort((a, b) => b.matchScore - a.matchScore);

  // 60% 相似度阈值熔断判定
  const maxL2Score = scoredL2.length > 0 ? scoredL2[0].matchScore : 0;
  const isFused = maxL2Score < 60;

  return {
    tenantId,
    topL1Cases: scoredL1.slice(0, topKPublic),
    allL1Cases: scoredL1,
    topL2Chunks: isFused ? [] : scoredL2.filter((c) => c.matchScore >= 60).slice(0, topKPrivate),
    allL2Chunks: scoredL2,
    circuitBreaker: {
      triggered: isFused,
      threshold: 60,
      maxScore: maxL2Score,
      reason: isFused
        ? `检测到库外/低相关诉求「${triggerTerm || customNote.slice(0, 14)}」，L2 私有库最高语义重排分仅 ${maxL2Score}%（低于 60% 熔断阈值）。系统已自动熔断私有切片召回，防止幻觉拼凑，降级采用公共行业通用规则生成。`
        : ''
    }
  };
}

/**
 * 根据原始文本内容动态推断适用的大促节点标签，避免污染全部 5 个节点
 */
function inferNodeTagsFromText(text, fallbackNode = '年前羽绒服大促') {
  const tags = [];
  if (/羽绒|年货|严寒|暴雪|冬装/.test(text)) tags.push('年前羽绒服大促');
  if (/双11|双十一|心动大牌日/.test(text)) tags.push('双11巅峰场');
  if (/周年庆|店庆/.test(text)) tags.push('周年庆大促');
  if (/国庆|换季|秋装/.test(text)) tags.push('国庆换季清仓');
  if (/五一|春季|春装|露营/.test(text)) tags.push('五一春季焕新');
  // 若文本属于通用内控规范（防套补/高奢控价/投流熔断），绑定当前节点及冬季主力节点
  if (tags.length === 0) {
    tags.push(fallbackNode);
  }
  return Array.from(new Set(tags));
}

/**
 * 三层自动化脱敏切片管道（供「三层脱敏入库 ETL」实时演示）
 * Layer 1: Regex 掩码（手机号、工号、邮箱）
 * Layer 2: 泛化 NER 属性化实体替换（真实商场名、常见姓氏+职衔人名 -> 属性占位符）
 * Layer 3: 数值比例保真扰动（金额统一乘以 0.90 隐秘系数并取整，保真 ROI 抹去真实流水）
 */
export function runThreeLayerDesensitization(rawText, docCategory = '运营新增复盘/内控规范', currentNode = '年前羽绒服大促') {
  const logs = [];
  let text = rawText || '';

  // Layer 1: 正则掩码层（手机号、员工工号、邮箱）
  let piiCount = 0;
  text = text.replace(/1[3-9]\d{9}/g, () => {
    piiCount++;
    return '[手机号已掩码]';
  });
  text = text.replace(/(?:工号|员工ID|飞书号)[:：]?\s*[A-Za-z0-9_-]{4,12}/g, () => {
    piiCount++;
    return '[内部工号已掩码]';
  });
  text = text.replace(/[\w.-]+@[\w.-]+\.\w+/g, () => {
    piiCount++;
    return '[邮箱已掩码]';
  });
  logs.push({
    layer: 'L1 正则掩码层 (Regex)',
    status: piiCount > 0 ? `拦截并掩码 ${piiCount} 处个人隐私/工号` : '扫描通过（未发现明文 PII）'
  });

  // Layer 2: 泛化 NER 属性化实体替换层（真实商场名 + 任意常见中文姓氏+职衔）
  let nerCount = 0;
  const mallRegex = /[\u4e00-\u9fa5]{2,6}(?:银泰|万达|王府井|百联|杉杉|首创|砂之船)[\u4e00-\u9fa5]{0,4}(?:奥特莱斯|奥莱|集团|广场)?/g;
  if (mallRegex.test(text)) {
    text = text.replace(mallRegex, () => {
      nerCount++;
      return '[区域头部-12万方奥莱主体]';
    });
  }
  const personTitleRegex =
    /[王张李刘陈杨黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段钱汤尹黎易常武乔贺赖龚文][\u4e00-\u9fa5]{0,2}(?:经理|总|店长|主管|运营|总监|主任|老师)/g;
  if (personTitleRegex.test(text)) {
    text = text.replace(personTitleRegex, () => {
      nerCount++;
      return '[对接负责人已脱敏]';
    });
  }
  logs.push({
    layer: 'L2 NER 属性化替换层',
    status: nerCount > 0 ? `泛化替换 ${nerCount} 处商业主体/人员实体，保留地域与业态检索标签` : '已保留标准行业特征词'
  });

  // Layer 3: 数值比例保真扰动层（万元金额 + 千元级单价/GPM 统一乘以 0.90，保真 ROI 比例）
  const scaleFactor = 0.9;
  let numCount = 0;
  text = text.replace(/(\d+(?:\.\d+)?)\s*(万元|万)(?!方)/g, (_, num, unit) => {
    numCount++;
    const perturbed = Math.max(1, Math.round(Number(num) * scaleFactor));
    return `${perturbed}${unit}(比例保真脱敏)`;
  });
  text = text.replace(/(\d{3,6})\s*元/g, (_, num) => {
    numCount++;
    const perturbed = Math.max(100, Math.round(Number(num) * scaleFactor));
    return `${perturbed}元(脱敏)`;
  });
  logs.push({
    layer: 'L3 数值比例保真扰动层',
    status: numCount > 0 ? `对 ${numCount} 处财务绝对值执行等比缩放（×0.9），ROI 比例 0 失真` : '未检测到敏感财务绝对值'
  });

  // 生成可入库的标准 L2 Chunk 对象（节点标签动态推断）
  const newChunkId = `L2-NEW-${String(dynamicL2Chunks.length + 1).padStart(2, '0')}`;
  const extractedKeywords = Array.from(
    new Set(
      text.match(/羽绒服|双11|核销|店员|套补|高奢|Coach|蔻驰|投流|ROI|GPM|职人|柜姐|补贴|850代1000|暴雪|停车|POS/gi) || [
        '奥莱',
        '大促',
        '内控'
      ]
    )
  );

  const newChunk = {
    id: newChunkId,
    layer: 'L2',
    tenantId: TENANT_INFO.tenantId,
    docCategory,
    docTitle: `《用户实时脱敏入库 · ${docCategory}》`,
    chunkTitle: text.slice(0, 26).replace(/\n/g, ' ') + '...',
    nodeTags: inferNodeTagsFromText(text, currentNode),
    keywords: extractedKeywords,
    content: text,
    isUserUploaded: true
  };

  return { desensitizedText: text, logs, newChunk };
}

/**
 * 将脱敏后的 Chunk 真正写入 L2 客户私有知识库并持久化至 localStorage
 */
export function commitChunkToL2(chunk) {
  dynamicL2Chunks.unshift(chunk);
  savePersistedL2Chunks(dynamicL2Chunks);
  return dynamicL2Chunks.length;
}
