const { DEFAULT_CDP_URL, listTabs, connect, scoreQianchuanTab, openTab, switchToTodayDate } = require("./cdp-client");
const { cleanText, num, money } = require("../lib/metrics");
const { sleep, randomDelay, evaluate } = require("./collector-runtime");
const {
  buildPlanExpression,
  buildEnsurePlanDataExpression,
  buildPlanTablePrepareExpression,
  buildSetPlanBaseOnlyExpression,
} = require("./expressions/plan");

function extractPlanContext(tabs = []) {
  for (const tab of tabs) {
    const url = String(tab.url || "");
    if (!url.includes("qianchuan.jinritemai.com")) continue;
    const adId = url.match(/[?&#](?:adId|uAId)=(\d+)/);
    if (adId) return { adId: adId[1] };
    const decoded = decodeURIComponent(url);
    const nestedAdId = decoded.match(/"uAId":"(\d+)"/) || decoded.match(/"adId":"(\d+)"/);
    if (nestedAdId) return { adId: nestedAdId[1] };
  }
  return {};
}

function buildDetailUrl(accountId, context = {}) {
  const params = new URLSearchParams({ aavid: accountId });
  if (context.adId) params.set("adId", context.adId);
  return `https://qianchuan.jinritemai.com/uni-prom/detail?${params.toString()}`;
}

async function preparePlanPage(client) {
  await evaluate(client, buildEnsurePlanDataExpression()).catch(() => null);
  await sleep(1500);
  for (let index = 0; index < 2; index += 1) {
    await evaluate(client, buildPlanTablePrepareExpression()).catch(() => null);
    await sleep(900);
  }
}

async function collectBaseOnlyPlanMetrics(client) {
  const toggle = await evaluate(client, buildSetPlanBaseOnlyExpression(true)).catch((error) => ({ ok: false, error: error.message }));
  if (!toggle?.ok) return { toggle, page: null };
  await sleep(toggle.clicked ? 1500 : 500);
  await preparePlanPage(client);
  const page = await waitForPlan(client, 8000);
  await evaluate(client, buildSetPlanBaseOnlyExpression(false)).catch(() => null);
  return { toggle, page };
}

async function waitForPlan(client, timeoutMs = 8000) {
  const startedAt = Date.now();
  let last = null;
  const expression = buildPlanExpression();
  while (Date.now() - startedAt < timeoutMs) {
    last = await evaluate(client, expression).catch((error) => ({ ok: false, error: error.message }));
    if (last?.ok) return last;
    await sleep(500);
  }
  return last || { ok: false, error: "plan_timeout" };
}

async function ensurePlanTab(cdpUrl, accountId) {
  const tabs = await listTabs(cdpUrl);
  const existing = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com/uni-prom/detail"))
    .sort((a, b) => scoreQianchuanTab(b) - scoreQianchuanTab(a))[0];
  if (existing?.webSocketDebuggerUrl) return existing;
  return openTab(cdpUrl, buildDetailUrl(accountId, extractPlanContext(tabs)));
}

async function runPlanCollector(options = {}) {
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const accountId = options.accountId || process.env.QIANCHUAN_ACCOUNT_ID || "";
  const startedAt = Date.now();
  let client = null;
  try {
    const tab = await ensurePlanTab(cdpUrl, accountId);
    client = connect(tab.webSocketDebuggerUrl);
    await client.send("Runtime.enable").catch(() => null);
    await client.send("Page.enable").catch(() => null);
    await randomDelay();
    const dateSwitch = await switchToTodayDate(client).catch((error) => ({ ok: false, reason: error.message }));
    if (!dateSwitch.ok) throw new Error(`plan_date_range_unconfirmed:${dateSwitch.reason || "unknown"}`);
    await preparePlanPage(client);
    let page = await waitForPlan(client, 8000);
    let reloaded = false;
    if (!page?.ok) {
      reloaded = true;
      await client.send("Page.reload", { ignoreCache: true }).catch(() => null);
      await sleep(1500);
      await randomDelay();
      await preparePlanPage(client);
      page = await waitForPlan(client, 8000);
    }
    if (!page?.ok) {
      return {
        ok: false,
        status: "skipped",
        error: "plan_timeout_after_reload",
        startedAt,
        finishedAt: Date.now(),
        reloaded,
        page,
      };
    }
    let baseOnly = null;
    if (!Number.isFinite(num(page.metrics?.baseSpend))) {
      baseOnly = await collectBaseOnlyPlanMetrics(client);
      const baseValue = money(num(baseOnly?.page?.metrics?.planTotalCost));
      if (Number.isFinite(baseValue) && baseValue > 0) {
        page.metrics = {
          ...(page.metrics || {}),
          baseSpend: baseValue,
          baseSpendSource: "plan_base_only_dom",
          baseSpendRows: baseOnly.page?.columns?.total?.rows,
        };
      }
    }
    return {
      ok: true,
      status: "ok",
      startedAt,
      finishedAt: Date.now(),
      reloaded,
      dateSwitch,
      metrics: page.metrics || {},
      page: {
        title: page.title || tab.title || "",
        url: page.url || tab.url || "",
        rowCount: page.rowCount || 0,
        textSample: cleanText(page.textSample || "").slice(0, 500),
        columns: page.columns || {},
        baseOnly: baseOnly ? { toggle: baseOnly.toggle, metrics: baseOnly.page?.metrics || {}, columns: baseOnly.page?.columns || {} } : null,
      },
    };
  } catch (error) {
    return { ok: false, status: "error", error: error.message, startedAt, finishedAt: Date.now() };
  } finally {
    if (client) client.close();
  }
}

module.exports = { runPlanCollector };
