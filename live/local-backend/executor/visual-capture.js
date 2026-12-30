const fs = require("fs");
const path = require("path");
const { DEFAULT_CDP_URL, listTabs, findQianchuanTab, connect, scoreQianchuanTab, openTab, switchToTodayDate } = require("./cdp-client");
const { buildTaskCenterUrl } = require("./task-route");
const { ensureDir } = require("../lib/local-files");
const { cleanText, num, money } = require("../lib/metrics");
const {
  buildPageProbeExpression,
  buildInvestOverviewPrepareExpression,
  buildTaskRoutePrepareExpression,
} = require("./expressions/visual");
const {
  buildOpenHourlyDetailExpression,
  buildHourlyScrollExpression,
  buildSetHourlyTableScrollFractionExpression,
  buildSortHourlyByTimeExpression,
  buildEnsureHourlyDetailDataExpression,
  buildSetHourlyBaseOnlyExpression,
  buildHourlyBreakdownExpression,
} = require("./expressions/hourly");

function detectHints(text) {
  const names = ["整体成交订单数", "成交订单数", "整体成交订单成本", "订单成本", "素材", "追投", "调控", "一键起量", "控成本", "综合ROI"];
  return names.filter((name) => text.includes(name));
}

function readNumberAfter(text, label, maxChars = 90) {
  const index = text.indexOf(label);
  if (index < 0) return null;
  const segment = text.slice(index + label.length, index + label.length + maxChars);
  const match = segment.match(/-?\d[\d,]*(?:\.\d+)?/);
  return match ? num(match[0]) : null;
}

function parseVisualMetrics(text) {
  const orderCount = readNumberAfter(text, "整体成交订单数") ?? readNumberAfter(text, "成交订单数");
  const orderCost = readNumberAfter(text, "整体成交订单成本") ?? readNumberAfter(text, "综合订单成本") ?? readNumberAfter(text, "订单成本");
  const overallCost = readNumberAfter(text, "综合成本");
  const overallRoi = readNumberAfter(text, "综合ROI");
  const dealAmount = readNumberAfter(text, "净成交金额", 120);
  const gpm = readNumberAfter(text, "GPM");
  const onlineCount = readNumberAfter(text, "实时在线人数");
  const totalViewers = readNumberAfter(text, "直播间整体观看人数") ?? readNumberAfter(text, "整体观看人数");
  const exposureWatchRate = readNumberAfter(text, "曝光观看率");
  const watchDealRate = readNumberAfter(text, "观看成交率") ?? readNumberAfter(text, "观看成交转化率");
  const metrics = {
    overallCost: money(overallCost),
    overallRoi: money(overallRoi),
    dealAmount: money(dealAmount),
    orderCount: Number.isFinite(orderCount) ? orderCount : null,
    orderCost: money(orderCost),
    gpm: money(gpm),
    onlineCount: Number.isFinite(onlineCount) ? Math.round(onlineCount) : null,
    totalViewers: Number.isFinite(totalViewers) ? Math.round(totalViewers) : null,
    exposureWatchRate: money(exposureWatchRate),
    watchDealRate: money(watchDealRate),
  };
  return Object.fromEntries(Object.entries(metrics).filter(([, value]) => Number.isFinite(value)));
}

function detectLiveStatus(text, metrics = {}, pageType = "") {
  const source = cleanText(text);
  const offAirPatterns = [
    /已下播/,
    /直播已结束/,
    /本场直播已结束/,
    /已结束\d*小时/,
    /已结束\d*分钟/,
    /已关播/,
    /下播/,
    /未开播/,
    /直播未开始/,
    /暂无直播/,
    /当前无直播/,
    /主播不在直播/,
  ];
  const livePatterns = [/直播中/, /实时在线人数/, /曝光观看率/, /直播间整体观看人数/, /GPM/];
  const matchedOffAir = offAirPatterns.find((pattern) => pattern.test(source));
  if (matchedOffAir) {
    return {
      status: "off_air",
      confidence: 0.95,
      reason: `页面出现下播文案：${matchedOffAir.source}`,
      pageType,
    };
  }
  if (Number(metrics.onlineCount) > 0) {
    return { status: "live", confidence: 0.9, reason: "实时在线人数大于 0", pageType };
  }
  if (pageType === "liveScreen" && Number(metrics.onlineCount) === 0 && livePatterns.some((pattern) => pattern.test(source))) {
    return { status: "suspected_off_air", confidence: 0.65, reason: "直播大屏在线人数为 0", pageType };
  }
  return { status: "unknown", confidence: 0, reason: "未识别到直播状态", pageType };
}

function summarizeLiveStatus(pages = []) {
  const signals = pages.map((page) => page.liveStatus).filter(Boolean);
  const off = signals.find((signal) => signal.status === "off_air");
  if (off) return { ...off, signals };
  const live = signals.find((signal) => signal.status === "live");
  if (live) return { ...live, signals };
  const suspected = signals.find((signal) => signal.status === "suspected_off_air");
  if (suspected) return { ...suspected, signals };
  return { status: "unknown", confidence: 0, reason: "未识别到直播状态", signals };
}

function classifyPage(page) {
  const url = String(page.url || "");
  const title = String(page.title || "");
  if (url.includes("/board-next") || title.includes("直播大屏")) return "liveScreen";
  if (url.includes("/uni-prom/overall")) return "investOverview";
  if (url.includes("/uni-prom/detail")) return "detail";
  return "qianchuan";
}

function classifyTabUrl(url) {
  const value = String(url || "");
  if (!value.includes("qianchuan.jinritemai.com")) return null;
  if (value.includes("/board-next")) return "liveScreen";
  if (value.includes("/uni-prom/overall")) return "investOverview";
  if (value.includes("/uni-prom/detail")) return "controlTable";
  return null;
}

function pickTabsByType(tabs = []) {
  const buckets = { liveScreen: [], investOverview: [], controlTable: [] };
  for (const tab of tabs) {
    if (tab.type !== "page") continue;
    const type = classifyTabUrl(tab.url);
    if (type && buckets[type]) buckets[type].push(tab);
  }
  const picked = {};
  for (const [type, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    list.sort((a, b) => scoreQianchuanTab(b) - scoreQianchuanTab(a));
    picked[type] = list[0];
  }
  return picked;
}

function extractLiveContext(tabs = []) {
  for (const tab of tabs) {
    const url = String(tab.url || "");
    if (!url.includes("qianchuan.jinritemai.com")) continue;
    const rid = url.match(/live_room_id=(\d+)/);
    if (!rid) continue;
    const aid = url.match(/anchorId=(\d+)/);
    return { liveRoomId: rid[1], anchorId: aid ? aid[1] : null };
  }
  return null;
}

function summarizeTabs(tabs = []) {
  return tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com"))
    .map((tab) => ({
      title: tab.title || "",
      url: tab.url || "",
      score: scoreQianchuanTab(tab),
      preferred: false,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

async function prepareTabForPageType(client, pageType) {
  if (pageType !== "investOverview") return;
  for (let i = 0; i < 2; i += 1) {
    try {
      await client.send("Runtime.evaluate", {
        expression: buildInvestOverviewPrepareExpression(),
        returnByValue: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 900));
    } catch {
      return;
    }
  }
}

async function autoNavigate(client, targetUrl, options = {}) {
  const timeout = options.timeout || 8000;
  await client.send("Page.navigate", { url: targetUrl });
  await new Promise((resolve) => setTimeout(resolve, timeout));
}

async function waitForControlTableReady(client, timeout = 18000) {
  const started = Date.now();
  let lastText = "";
  while (Date.now() - started < timeout) {
    try {
      const result = await client.send("Runtime.evaluate", {
        expression: `(() => String(document.body?.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 500))()`,
        returnByValue: true,
      });
      lastText = cleanText(result.result?.value || "");
      const hasTaskCenterSignal = /任务中心|任务名称|任务ID|素材追投|放量追投|画面追投|一键起量|控成本|调控/.test(lastText);
      const stillLoading = /抖音号[：:]\\s*加载中|加载中\\.\\.\\.|加载中/.test(lastText) && !hasTaskCenterSignal;
      if (hasTaskCenterSignal && !stillLoading) return { ready: true, waitedMs: Date.now() - started, lastText };
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return { ready: false, waitedMs: Date.now() - started, lastText };
}

async function waitForPageTypeReady(client, pageType) {
  if (pageType !== "controlTable") return null;
  return waitForControlTableReady(client);
}

async function prepareTabForTaskRoute(client, route) {
  const expression = buildTaskRoutePrepareExpression(route);
  if (!expression) return null;
  try {
    const result = await client.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
    });
    const value = result.result?.value || null;
    if (value?.clicked) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await waitForControlTableReady(client, 8000);
    }
    return value;
  } catch {
    return null;
  }
}

async function probeTab(tab) {
  const client = connect(tab.webSocketDebuggerUrl);
  try {
    const result = await client.send("Runtime.evaluate", {
      expression: buildPageProbeExpression(),
      returnByValue: true,
    });
    const page = result.result?.value || {};
    return {
      title: page.title || tab.title || "",
      url: page.url || tab.url || "",
      text: cleanText(page.text || ""),
      tasks: Array.isArray(page.tasks) ? page.tasks : [],
    };
  } finally {
    client.close();
  }
}

async function scanTaskTabs(tabs = []) {
  const qianchuanTabs = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com"))
    .sort((a, b) => scoreQianchuanTab(b) - scoreQianchuanTab(a))
    .slice(0, 8);
  const pages = [];
  for (const tabItem of qianchuanTabs) {
    try {
      const page = await probeTab(tabItem);
      const pageType = classifyPage(page);
      const taskHints = detectHints(page.text).filter((hint) => ["素材", "追投", "调控", "一键起量", "控成本"].includes(hint));
      const shouldKeepTasks = pageType === "detail";
      pages.push({
        title: page.title,
        url: page.url,
        pageType,
        hints: taskHints,
        tasks: (shouldKeepTasks ? page.tasks : []).map((task) => ({
          ...task,
          sourceTitle: page.title,
          sourceUrl: page.url,
          sourcePageType: pageType,
        })),
      });
    } catch (error) {
      pages.push({ title: tabItem.title || "", url: tabItem.url || "", error: error.message, tasks: [] });
    }
  }
  const tasks = pages.flatMap((page) => page.tasks || []);
  return { capturedAt: Date.now(), pages, tasks };
}

function hasNonEmptyParam(url, key) {
  try {
    const parsed = new URL(url);
    return Boolean(parsed.searchParams.get(key));
  } catch {
    return false;
  }
}

function taskCenterUrlFromSource(sourceUrl, accountId) {
  try {
    const parsed = new URL(sourceUrl);
    if (!parsed.hostname.includes("qianchuan.jinritemai.com")) return "";
    parsed.pathname = "/uni-prom/detail";
    parsed.searchParams.set("aavid", accountId);
    parsed.searchParams.set("uniDetail", "{}");

    const hashParams = new URLSearchParams(String(parsed.hash || "").replace(/^#/, ""));
    let detail = {};
    try {
      detail = JSON.parse(hashParams.get("uniDetail") || "{}");
    } catch {
      detail = {};
    }
    detail.tb = "uni_task_center";
    if (!detail.edc) detail.edc = "liveRace";
    if (!detail.cst) detail.cst = "0";
    if (!detail.cc) {
      detail.cc = JSON.stringify({ sk: "", ccft: "0", p: "1", ps: "10", st: "asc", sf: "" });
    }
    hashParams.set("uniDetail", JSON.stringify(detail));
    parsed.hash = hashParams.toString();
    return parsed.toString();
  } catch {
    return "";
  }
}

function buildTaskCenterUrlFromTabs(accountId, tabs = []) {
  const detailTabs = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com/uni-prom/detail"))
    .map((tab) => {
      const url = String(tab.url || "");
      let score = scoreQianchuanTab(tab);
      if (url.includes("uni_task_center")) score += 80;
      if (hasNonEmptyParam(url, "adId")) score += 60;
      if (url.includes("uAId%5C%22%3A%5C%22") || url.includes('"uAId"')) score += 40;
      if (url.includes("tb%22%3A%22data") || url.includes("tb%22%3A%22creative")) score += 20;
      return { url, score };
    })
    .sort((a, b) => b.score - a.score);
  for (const item of detailTabs) {
    const url = taskCenterUrlFromSource(item.url, accountId);
    if (url) return url;
  }
  return buildTaskCenterUrl(accountId);
}

function taskTypeForRoute(route) {
  if (route === "materialBoost") return "materialBoost";
  if (route === "oneClickLift") return "oneClickLift";
  return "";
}

function filterTasksForRoute(tasks = [], route = "control") {
  const taskType = taskTypeForRoute(route);
  if (route === "materialBoost") return tasks.filter((task) => ["materialBoost", "materialCostControl"].includes(task.taskType));
  return taskType ? tasks.filter((task) => task.taskType === taskType) : tasks;
}

function dedupeTasksById(tasks = []) {
  const result = [];
  const indexByKey = new Map();
  for (const task of tasks) {
    const key = task.taskId || task.id || `${task.name || ""}:${task.rawText || ""}`.slice(0, 120);
    if (!key) {
      result.push(task);
      continue;
    }
    if (!indexByKey.has(key)) {
      indexByKey.set(key, result.length);
      result.push(task);
      continue;
    }
    const index = indexByKey.get(key);
    const existing = result[index] || {};
    const existingSpend = Number(existing.spend);
    const nextSpend = Number(task.spend);
    if (Number.isFinite(nextSpend) && (!Number.isFinite(existingSpend) || nextSpend > existingSpend)) {
      result[index] = task;
    }
  }
  return result;
}

function buildAutoCollectTargets(accountId, liveContext = null, route = "overall", tabs = []) {
  const targets = [];
  if (route === "overall") {
    targets.push({
      pageType: "investOverview",
      label: "投放管理总览",
      url: `https://qianchuan.jinritemai.com/uni-prom/overall?aavid=${encodeURIComponent(accountId)}`,
    });
  }
  if (["control", "materialBoost", "oneClickLift"].includes(route)) {
    targets.push({
      pageType: "controlTable",
      label: route === "materialBoost" ? "素材追投任务" : route === "oneClickLift" ? "一键起量任务" : "任务中心",
      url: buildTaskCenterUrlFromTabs(accountId, tabs),
      route,
    });
  }
  // 直播大屏永远在 targets 里，复用逻辑决定实际采集；
  // 只有走兜底导航时需要 liveRoomId（anchorId 可选，千川对空 anchorId 兼容）
  const liveTarget = {
    pageType: "liveScreen",
    label: "直播大屏",
    url: null,
  };
  if (liveContext && liveContext.liveRoomId) {
    const params = new URLSearchParams({
      live_room_id: liveContext.liveRoomId,
      aavid: accountId,
      fromModule: "uni_promotion_v2",
    });
    if (liveContext.anchorId) params.set("anchorId", liveContext.anchorId);
    liveTarget.url = `https://qianchuan.jinritemai.com/board-next?${params.toString()}`;
  }
  if (route === "overall") targets.push(liveTarget);
  return targets;
}

function parseOverviewMetrics(text, page = {}) {
  const planBaseSpend = money(num(page.planMetrics?.baseSpend));
  return Object.fromEntries(Object.entries({
    ...parseVisualMetrics(text),
    baseSpend: Number.isFinite(planBaseSpend) ? planBaseSpend : money(readNumberAfter(text, "基础消耗")),
    baseSpendRows: num(page.planMetrics?.baseSpendRows),
    baseSpendSource: page.planMetrics?.baseSpendSource || undefined,
    hourCost: money(readNumberAfter(text, "小时消耗") ?? readNumberAfter(text, "近1小时消耗")),
    hourRoi: money(readNumberAfter(text, "小时ROI") ?? readNumberAfter(text, "近1小时ROI")),
  }).filter(([, value]) => Number.isFinite(value) || (typeof value === "string" && value)));
}

async function setHourlyBaseOnly(client, enabled, options = {}) {
  const attempts = Math.max(1, Number(options.attempts) || 3);
  const settleMs = Math.max(300, Number(options.settleMs) || 1800);
  const history = [];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const setResponse = await client.send("Runtime.evaluate", {
      expression: buildSetHourlyBaseOnlyExpression(enabled),
      returnByValue: true,
    }).catch((error) => ({ result: { value: { ok: false, reason: error.message } } }));
    const setResult = setResponse.result?.value || { ok: false, reason: "base_only_toggle_empty_result" };
    await new Promise((resolve) => setTimeout(resolve, setResult.clicked ? settleMs : 500));
    const verifyResponse = await client.send("Runtime.evaluate", {
      expression: buildSetHourlyBaseOnlyExpression(enabled, false),
      returnByValue: true,
    }).catch((error) => ({ result: { value: { ok: false, reason: error.message } } }));
    const verifyResult = verifyResponse.result?.value || { ok: false, reason: "base_only_verify_empty_result" };
    history.push({ attempt, set: setResult, verify: verifyResult });
    if (verifyResult.ok && verifyResult.checked === enabled) {
      return { ...verifyResult, clicked: Boolean(setResult.clicked), attempts: history };
    }
    await client.send("Runtime.evaluate", {
      expression: buildEnsureHourlyDetailDataExpression(),
      returnByValue: true,
    }).catch(() => null);
    await new Promise((resolve) => setTimeout(resolve, 900));
  }
  const last = history.at(-1) || {};
  return {
    ok: false,
    wanted: enabled,
    clicked: false,
    reason: last.verify?.reason || last.set?.reason || "base_only_toggle_retry_exhausted",
    attempts: history,
  };
}

function currentHourlyRow(rows = [], date = new Date()) {
  const minutesNow = date.getHours() * 60 + date.getMinutes();
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const currentHour = date.getHours();
  for (const row of rows) {
    const text = String(row.time || row.raw || "");
    const matched = text.match(/(20\d{2}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/);
    if (!matched) continue;
    if (matched[1] === dateKey && Number(matched[2]) === currentHour) return row;
  }
  for (const row of rows) {
    const text = String(row.time || row.raw || "");
    const matched = text.match(/^(\d{1,2}):00\b/);
    if (!matched) continue;
    if (Number(matched[1]) === currentHour) return row;
  }
  for (const row of rows) {
    const text = String(row.time || row.raw || "");
    const matches = [...text.matchAll(/(\d{1,2})(?::(\d{2}))?/g)];
    if (matches.length < 2) continue;
    let start = Number(matches[0][1]) * 60 + Number(matches[0][2] || 0);
    let end = Number(matches[1][1]) * 60 + Number(matches[1][2] || 0);
    if (end <= start) end += 24 * 60;
    let now = minutesNow;
    if (now < start && end > 24 * 60) now += 24 * 60;
    if (now >= start && now < end) return row;
  }
  return null;
}

function hourlyRowKey(row, date = new Date()) {
  const text = String(row?.time || row?.raw || "").trim();
  const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const full = text.match(/(20\d{2}-\d{2}-\d{2})\s+(\d{1,2}):(\d{2})/);
  if (full) return `${full[1]} ${String(Number(full[2])).padStart(2, "0")}:00`;
  const hour = text.match(/^(\d{1,2})(?::00)?\b/);
  if (hour) return `${dateKey} ${String(Number(hour[1])).padStart(2, "0")}:00`;
  return text;
}

function mergeHourlyBaseRows(rows = [], baseRows = [], date = new Date()) {
  const baseByKey = new Map();
  baseRows.forEach((row) => {
    const key = hourlyRowKey(row, date);
    if (key && !baseByKey.has(key)) baseByKey.set(key, row);
  });
  return rows.map((row) => {
    const base = baseByKey.get(hourlyRowKey(row, date));
    if (!base) return row;
    return {
      ...row,
      baseCost: Number.isFinite(Number(base.cost)) ? base.cost : null,
      baseRoi: Number.isFinite(Number(base.roi)) ? base.roi : null,
      baseRaw: base.raw || "",
    };
  });
}

async function collectHourlyRowsAcrossTable(client) {
  const fractions = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const byKey = new Map();
  let page = {};
  for (const fraction of fractions) {
    await client.send("Runtime.evaluate", {
      expression: buildSetHourlyTableScrollFractionExpression(fraction),
      returnByValue: true,
    }).catch(() => null);
    await new Promise((resolve) => setTimeout(resolve, 450));
    const evalResult = await client.send("Runtime.evaluate", {
      expression: buildHourlyBreakdownExpression(),
      returnByValue: true,
    }).catch(() => ({ result: { value: {} } }));
    const currentPage = evalResult.result?.value || {};
    if (!page.url && currentPage.url) page = currentPage;
    const rows = Array.isArray(currentPage.hourlyRows) ? currentPage.hourlyRows : [];
    rows.forEach((row) => {
      const key = hourlyRowKey(row);
      if (!key) return;
      const previous = byKey.get(key);
      const previousScore = (Number.isFinite(Number(previous?.cost)) ? 2 : 0) + (Number.isFinite(Number(previous?.roi)) ? 2 : 0) + String(previous?.raw || "").length / 1000;
      const nextScore = (Number.isFinite(Number(row?.cost)) ? 2 : 0) + (Number.isFinite(Number(row?.roi)) ? 2 : 0) + String(row?.raw || "").length / 1000;
      if (!previous || nextScore >= previousScore) byKey.set(key, row);
    });
  }
  const rows = Array.from(byKey.values()).sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));
  return { ...page, hourlyRows: rows, scanFractions: fractions };
}

async function collectHourlyRowsWithTimeSort(client) {
  await client.send("Runtime.evaluate", {
    expression: buildSortHourlyByTimeExpression(),
    returnByValue: true,
  }).catch(() => null);
  await new Promise((resolve) => setTimeout(resolve, 900));
  let page = await collectHourlyRowsAcrossTable(client);
  if (currentHourlyRow(page.hourlyRows)) return page;
  await client.send("Runtime.evaluate", {
    expression: buildSortHourlyByTimeExpression(),
    returnByValue: true,
  }).catch(() => null);
  await new Promise((resolve) => setTimeout(resolve, 900));
  const secondPage = await collectHourlyRowsAcrossTable(client);
  return currentHourlyRow(secondPage.hourlyRows) ? secondPage : page;
}

async function collectHourlyRowsUntilReady(client, options = {}) {
  const attempts = Math.max(1, options.attempts || 1);
  const delayMs = Math.max(0, options.delayMs || 0);
  const requireCurrent = Boolean(options.requireCurrent);
  let lastPage = { hourlyRows: [] };
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt > 1 && delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    const page = await collectHourlyRowsWithTimeSort(client);
    const rows = Array.isArray(page.hourlyRows) ? page.hourlyRows : [];
    lastPage = { ...page, readyAttempt: attempt };
    if (rows.length && (!requireCurrent || currentHourlyRow(rows))) return lastPage;
  }
  return { ...lastPage, readyAttempt: attempts, readyTimeout: true };
}

async function collectHourlyBreakdown(options = {}, allTabs = []) {
  const dataDir = options.dataDir;
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const accountId = options.accountId || options.expectedAccountId || "";
  const collectedAt = Date.now();
  ensureDir(path.join(dataDir, "visual"));
  const detailTab = allTabs.find((tab) => tab.type === "page" && String(tab.url || "").includes("/uni-prom/detail"));
  let overviewTab = allTabs.find((tab) => tab.type === "page" && String(tab.url || "").includes("/uni-prom/overall"));
  if (!overviewTab && options.openMissingTabs && accountId) {
    overviewTab = await openTab(cdpUrl, `https://qianchuan.jinritemai.com/uni-prom/overall?aavid=${encodeURIComponent(accountId)}`);
    await new Promise((resolve) => setTimeout(resolve, 6500));
  }
  const sourceTab = detailTab || overviewTab;
  if (!sourceTab?.webSocketDebuggerUrl) {
    return {
      ok: true,
      collectedAt,
      capturedAt: collectedAt,
      title: "单小时明细采集",
      pageType: "hourlyCollect",
      route: "hourly",
      mode: "auto_collect_hourly",
      pages: [],
      hourlyBreakdown: { status: "empty", error: "no_invest_overview_tab", rows: [] },
      extractedMetrics: {},
      taskScan: { capturedAt: collectedAt, pages: [], tasks: [], taskType: "all" },
    };
  }
  const client = connect(sourceTab.webSocketDebuggerUrl);
  try {
    let opened = { reusedDetailTab: Boolean(detailTab), tabUrl: sourceTab.url };
    if (detailTab) {
      const ensureResult = await client.send("Runtime.evaluate", {
        expression: buildEnsureHourlyDetailDataExpression(),
        returnByValue: true,
      });
      opened = { ...opened, ensure: ensureResult.result?.value || {} };
      await new Promise((resolve) => setTimeout(resolve, 2500));
    } else {
      await waitForPageTypeReady(client, "investOverview");
      await prepareTabForPageType(client, "investOverview");
      const openResult = await client.send("Runtime.evaluate", {
        expression: buildOpenHourlyDetailExpression(),
        returnByValue: true,
      });
      opened = { ...opened, ...(openResult.result?.value || {}) };
      await new Promise((resolve) => setTimeout(resolve, opened.clicked ? 7500 : 1200));
      await client.send("Runtime.evaluate", {
        expression: buildEnsureHourlyDetailDataExpression(),
        returnByValue: true,
      }).catch(() => null);
    }
    const dateSwitch = await switchToTodayDate(client).catch((error) => ({ ok: false, reason: error.message }));
    if (!dateSwitch.ok) throw new Error(`hourly_date_range_unconfirmed:${dateSwitch.reason || "unknown"}`);
    const totalBaseToggle = await setHourlyBaseOnly(client, false, { attempts: 3, settleMs: 1800 });
    if (!totalBaseToggle.ok) throw new Error(`hourly_total_toggle_unconfirmed:${totalBaseToggle.reason || "unknown"}`);
    for (let i = 0; i < 3; i += 1) {
      await client.send("Runtime.evaluate", {
        expression: buildHourlyScrollExpression(),
        returnByValue: true,
      });
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
    const page = await collectHourlyRowsUntilReady(client, { attempts: 2, delayMs: 900, requireCurrent: true });
    const totalRows = Array.isArray(page.hourlyRows) ? page.hourlyRows : [];
    const baseToggle = await setHourlyBaseOnly(client, true, { attempts: 3, settleMs: 3200 });
    let basePage = { hourlyRows: [], readyAttempt: 0, readyTimeout: true };
    if (baseToggle.ok) {
      for (let i = 0; i < 2; i += 1) {
        await client.send("Runtime.evaluate", {
          expression: buildHourlyScrollExpression(),
          returnByValue: true,
        }).catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      basePage = await collectHourlyRowsUntilReady(client, { attempts: 3, delayMs: 1400, requireCurrent: true });
    }
    const baseRows = Array.isArray(basePage.hourlyRows) ? basePage.hourlyRows : [];
    await client.send("Runtime.evaluate", {
      expression: buildEnsureHourlyDetailDataExpression(),
      returnByValue: true,
    }).catch(() => null);
    const finalTotalToggle = await setHourlyBaseOnly(client, false, { attempts: 3, settleMs: 2200 });
    let finalTotalPage = page;
    if (finalTotalToggle.ok) {
      for (let i = 0; i < 2; i += 1) {
        await client.send("Runtime.evaluate", {
          expression: buildHourlyScrollExpression(),
          returnByValue: true,
        }).catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
      finalTotalPage = await collectHourlyRowsUntilReady(client, { attempts: 2, delayMs: 900, requireCurrent: true });
    }
    const finalTotalRows = finalTotalToggle.ok && Array.isArray(finalTotalPage.hourlyRows) && finalTotalPage.hourlyRows.length
      ? finalTotalPage.hourlyRows
      : totalRows;
    const rows = mergeHourlyBaseRows(finalTotalRows, baseRows);
    const current = currentHourlyRow(rows);
    const filename = `auto-${collectedAt}-hourly.png`;
    const screenshotPath = await saveScreenshot(client, path.join(dataDir, "visual", filename));
    const hourlyBreakdown = {
      status: rows.length ? "ok" : "empty",
      collectedAt,
      opened: {
        ...opened,
        totalBaseToggle,
        baseToggle,
        finalTotalToggle,
      },
      rows,
      baseRows,
      initialTotalRows: totalRows,
      current,
      headers: finalTotalPage.headers || page.headers || [],
      baseHeaders: basePage.headers || [],
      diagnostics: {
        totalReadyAttempt: page.readyAttempt || null,
        baseReadyAttempt: basePage.readyAttempt || null,
        baseReadyTimeout: Boolean(basePage.readyTimeout),
        finalTotalReadyAttempt: finalTotalPage.readyAttempt || null,
      },
      sourceUrl: finalTotalPage.url || page.url || sourceTab.url,
      sourceTitle: finalTotalPage.title || page.title || sourceTab.title,
      error: rows.length ? null : "hourly_rows_not_found",
    };
    return {
      ok: true,
      collectedAt,
      capturedAt: collectedAt,
      cdpUrl,
      tabUrl: finalTotalPage.url || page.url || sourceTab.url,
      title: "单小时明细采集",
      pageType: "hourlyCollect",
      route: "hourly",
      mode: "auto_collect_hourly",
      pages: [{
        label: "单小时明细",
        pageType: "hourlyDetail",
        title: finalTotalPage.title || page.title || sourceTab.title || "投放管理",
        url: finalTotalPage.url || page.url || sourceTab.url,
        metrics: {},
        tasks: [],
        hourlyRows: rows,
        hourlyBaseRows: baseRows,
        hourlyInitialRows: totalRows,
        error: rows.length ? null : "hourly_rows_not_found",
        screenshot: screenshotPath ? `/visual/${filename}` : null,
      }],
      hourlyBreakdown,
      dateSwitch,
      extractedMetrics: {},
      taskScan: { capturedAt: collectedAt, pages: [], tasks: [], taskType: "all" },
      screenshot: screenshotPath ? `/visual/${filename}` : null,
      textSample: cleanText(finalTotalPage.text || page.text || "").slice(0, 220),
      detectedHints: ["单小时", "ROI", "消耗"].filter((hint) => cleanText(finalTotalPage.text || page.text || "").includes(hint) || hint === "单小时"),
    };
  } finally {
    client.close();
  }
}

function summarizeAutoCollectPages(pages) {
  const summary = {};
  const overview = pages.find((page) => page.pageType === "investOverview" && !page.error)?.metrics || {};
  const live = pages.find((page) => page.pageType === "liveScreen" && !page.error)?.metrics || {};
  ["overallCost", "overallRoi", "dealAmount", "baseSpend", "hourCost", "hourRoi", "watchDealRate"].forEach((key) => {
    const value = overview[key] ?? live[key];
    if (Number.isFinite(value)) summary[key] = value;
  });
  ["gpm", "onlineCount", "totalViewers", "exposureWatchRate"].forEach((key) => {
    const value = live[key] ?? overview[key];
    if (Number.isFinite(value)) summary[key] = value;
  });
  summary.tasks = pages.flatMap((page) => page.pageType === "controlTable" ? (page.tasks || []) : []);
  return summary;
}

async function collectExistingTab(tab, pageType, label, dataDir, collectedAt, options = {}) {
  const client = connect(tab.webSocketDebuggerUrl);
  try {
    if (options.navigateUrl) {
      await autoNavigate(client, options.navigateUrl, { timeout: options.navigateTimeout || 6500 });
    }
    await waitForPageTypeReady(client, pageType);
    const dateSwitch = await switchToTodayDate(client).catch((error) => ({ ok: false, reason: error.message }));
    if (!dateSwitch.ok) throw new Error(`visual_date_range_unconfirmed:${dateSwitch.reason || "unknown"}`);
    const taskPrepare = await prepareTabForTaskRoute(client, options.route);
    await prepareTabForPageType(client, pageType);
    const evalResult = await client.send("Runtime.evaluate", {
      expression: buildPageProbeExpression(),
      returnByValue: true,
    });
  const page = evalResult.result?.value || {};
  const text = cleanText(page.text || "");
  const filename = `auto-${collectedAt}-${pageType}.png`;
  const screenshotPath = await saveScreenshot(client, path.join(dataDir, "visual", filename));
  const metrics = pageType === "investOverview" ? parseOverviewMetrics(text, page) : parseVisualMetrics(text);
  const tasks = pageType === "controlTable" ? (Array.isArray(page.tasks) ? page.tasks : []) : [];
  return {
      url: page.url || tab.url,
      title: page.title || tab.title || label,
      label,
      pageType,
      metrics,
      tasks: tasks.map((task) => ({
        ...task,
        sourceTitle: page.title || label,
      sourceUrl: page.url || tab.url,
      sourcePageType: pageType,
    })),
      textSample: text.slice(0, 180),
      liveStatus: detectLiveStatus(text, metrics, pageType),
      screenshot: screenshotPath ? `/visual/${filename}` : null,
      mode: "reuse_tab",
      taskPrepare,
      dateSwitch,
    };
  } finally {
    client.close();
  }
}

async function saveScreenshot(client, filePath) {
  try {
    const screenshot = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(filePath, Buffer.from(screenshot.data || "", "base64"));
    return filePath;
  } catch {
    return null;
  }
}

async function reloadTabBeforeCollect(tab) {
  let client = null;
  try {
    client = connect(tab.webSocketDebuggerUrl);
    await client.send("Page.reload", { ignoreCache: true });
    await new Promise((resolve) => setTimeout(resolve, 5000));
  } catch {
    // Reload is best-effort: stale-page protection should never block collection.
  } finally {
    if (client) client.close();
  }
}

async function runAutoCollect(options = {}) {
  const dataDir = options.dataDir;
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const collectedAt = Date.now();
  const route = ["overall", "control", "materialBoost", "oneClickLift", "hourly"].includes(options.route) ? options.route : "overall";
  ensureDir(path.join(dataDir, "visual"));

  let allTabs = [];
  try {
    allTabs = await listTabs(cdpUrl);
  } catch {
    throw new Error(`无法连接 CDP 浏览器：${cdpUrl}，请先用远程调试端口启动 Chrome`);
  }
  const pickedTabs = pickTabsByType(allTabs);
  const liveContext = extractLiveContext(allTabs);

  const accountId = options.accountId || options.expectedAccountId || "";
  if (!accountId) throw new Error("missing_account_id");

  if (route === "hourly") {
    return collectHourlyBreakdown({ ...options, dataDir, cdpUrl, accountId }, allTabs);
  }

  const pages = [];
  const targets = buildAutoCollectTargets(accountId, liveContext, route, allTabs);

  const reusedTypes = [];
  for (const target of targets) {
    const existing = pickedTabs[target.pageType];
    const isTaskRoute = target.pageType === "controlTable" && ["control", "materialBoost", "oneClickLift"].includes(route);
    if (!existing) {
      if (options.openMissingTabs && target.url) {
        try {
          const opened = await openTab(cdpUrl, target.url);
          await new Promise((resolve) => setTimeout(resolve, 7000));
          const collected = opened?.webSocketDebuggerUrl
            ? await collectExistingTab(opened, target.pageType, target.label, dataDir, collectedAt, { route: target.route })
            : {
                url: opened?.url || target.url,
                title: target.label,
                label: target.label,
                pageType: target.pageType,
                metrics: {},
                tasks: [],
                error: "opened_tab_missing_debugger_url",
                mode: "open_tab_failed",
              };
          pages.push({ ...collected, mode: collected.mode === "reuse_tab" ? "open_tab_collect" : collected.mode });
          reusedTypes.push(target.pageType);
          continue;
        } catch (error) {
          pages.push({
            url: target.url,
            title: target.label,
            label: target.label,
            pageType: target.pageType,
            metrics: {},
            tasks: [],
            error: `open_missing_tab_failed: ${error.message}`,
            mode: "open_missing_tab_failed",
          });
          continue;
        }
      }
      // 严格模式：找不到对应类型 tab 就 skip，绝不主动导航覆盖用户其他 tab
      pages.push({
        url: null,
        title: target.label,
        label: target.label,
        pageType: target.pageType,
        metrics: {},
        tasks: [],
        error: "no_reusable_tab",
        mode: "skip_no_tab",
      });
      continue;
    }
    try {
      const watchdogRefresh = options.refreshBeforeCollect === true;
      if (watchdogRefresh) await reloadTabBeforeCollect(existing);
      const collected = await collectExistingTab(existing, target.pageType, target.label, dataDir, collectedAt, {
        navigateUrl: isTaskRoute ? target.url : "",
        navigateTimeout: isTaskRoute ? 7000 : 0,
        route: target.route,
      });
      pages.push({
        ...collected,
        watchdogRefresh,
        watchdogReason: watchdogRefresh ? (options.watchdogReason || "refresh_before_collect") : "",
      });
      reusedTypes.push(target.pageType);
    } catch (error) {
      pages.push({
        url: existing.url,
        title: target.label,
        label: target.label,
        pageType: target.pageType,
        metrics: {},
        tasks: [],
        error: error.message,
        mode: "reuse_tab_failed",
      });
    }
  }

  const summary = summarizeAutoCollectPages(pages);
  const liveStatus = summarizeLiveStatus(pages);
  const shouldScanAllTaskTabs = route === "control";
  const scannedTaskTabs = shouldScanAllTaskTabs ? await scanTaskTabs(await listTabs(cdpUrl)) : null;
  const taskPages = scannedTaskTabs?.pages || pages.filter((page) => page.pageType === "controlTable");
  const extractedMetrics = Object.fromEntries(Object.entries(summary).filter(([key, value]) => key !== "tasks" && Number.isFinite(value)));
  const rawTaskScanTasks = dedupeTasksById([...(summary.tasks || []), ...((scannedTaskTabs?.tasks) || [])]);
  const taskScanTasks = dedupeTasksById(filterTasksForRoute(rawTaskScanTasks, route));
  const filteredTaskPages = route === "overall" ? taskPages : taskPages.map((page) => ({
    ...page,
    tasks: filterTasksForRoute(page.tasks || [], route),
  }));
  const titleMap = {
    overall: "整体指标采集",
    control: "调控任务采集",
    materialBoost: "素材追投采集",
    oneClickLift: "一键起量采集",
  };
  return {
    ok: true,
    collectedAt,
    capturedAt: collectedAt,
      cdpUrl,
      tabUrl: pages.find((page) => page.pageType === "liveScreen")?.url || pages[0]?.url || "",
    title: titleMap[route] || "分路线采集",
    pageType: route === "overall" ? "autoCollect" : `${route}Collect`,
    pages,
    summary,
    liveStatus,
    extractedMetrics,
    taskScan: {
      capturedAt: collectedAt,
      pages: filteredTaskPages,
      tasks: taskScanTasks,
      taskType: taskTypeForRoute(route) || "all",
      rawTaskCount: rawTaskScanTasks.length,
    },
    screenshot: pages.find((page) => page.screenshot)?.screenshot || null,
    detectedHints: pages.flatMap((page) => detectHints(JSON.stringify(page.metrics || {}))),
    textSample: "",
    mode: `auto_collect_${route}`,
    route,
    liveContext: liveContext || null,
    materialRotation: null,
    reusedTabs: reusedTypes,
  };
}

async function runVisualCapture(options = {}) {
  if (options.autoCollect) {
    return runAutoCollect(options);
  }
  const dataDir = options.dataDir;
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const startedAt = Date.now();
  ensureDir(path.join(dataDir, "visual"));

  let tab = null;
  let tabCandidates = [];
  let allTabs = [];
  try {
    allTabs = await listTabs(cdpUrl);
    tabCandidates = summarizeTabs(allTabs);
    tab = await findQianchuanTab(cdpUrl);
  } catch {
    throw new Error(`无法连接 CDP 浏览器：${cdpUrl}，请先用远程调试端口启动 Chrome`);
  }
  if (!tab) throw new Error("未找到已打开的千川页面，请用 CDP Chrome 打开千川后台");
  const client = connect(tab.webSocketDebuggerUrl);

  try {
    const evalResult = await client.send("Runtime.evaluate", {
      expression: `(() => ({ title: document.title, url: location.href, text: document.body.innerText }))()`,
      returnByValue: true,
    });
    const page = evalResult.result?.value || {};
    const filename = `visual-${startedAt}.png`;
    const screenshotPath = await saveScreenshot(client, path.join(dataDir, "visual", filename));

    const text = cleanText(page.text);
    const selectedUrl = page.url || tab.url;
    const selectedTitle = page.title || tab.title;
    tabCandidates = tabCandidates.map((candidate) => ({
      ...candidate,
      preferred: candidate.url === tab.url,
    }));
    return {
      ok: true,
      capturedAt: startedAt,
      cdpUrl,
      tabUrl: selectedUrl,
      title: selectedTitle,
      pageType: classifyPage({ url: selectedUrl, title: selectedTitle }),
      screenshot: screenshotPath ? `/visual/${filename}` : null,
      textSample: text.slice(0, 260),
      detectedHints: detectHints(text),
      extractedMetrics: parseVisualMetrics(text),
      taskScan: await scanTaskTabs(allTabs),
      tabCandidates,
      mode: "read_only",
    };
  } finally {
    client.close();
  }
}

module.exports = { runVisualCapture };
