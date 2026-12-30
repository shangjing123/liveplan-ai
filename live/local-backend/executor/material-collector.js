const { DEFAULT_CDP_URL, listTabs, connect, scoreQianchuanTab, openTab } = require("./cdp-client");
const { num, money } = require("../lib/metrics");
const { sleep, randomDelay, evaluateAsync: evaluate } = require("./collector-runtime");
const {
  buildEnsureMaterialTabExpression,
  buildMaterialPrepareExpression,
  buildHorizontalScrollExpression,
  buildSortConversionExpression,
  buildExtractMaterialsExpression,
  buildNextPageExpression,
} = require("./expressions/materials");

function buildDetailUrl(accountId) {
  const detail = encodeURIComponent(JSON.stringify({ tb: "material" }));
  return `https://qianchuan.jinritemai.com/uni-prom/detail?aavid=${encodeURIComponent(accountId)}&uniDetail=%7B%7D#uniDetail=${detail}`;
}

function materialUrlFromSource(sourceUrl, accountId) {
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
    detail.tb = "material";
    hashParams.set("uniDetail", JSON.stringify(detail));
    parsed.hash = hashParams.toString();
    return parsed.toString();
  } catch {
    return "";
  }
}

function buildMaterialUrlFromTabs(accountId, tabs = []) {
  const detailTabs = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com/uni-prom/detail"))
    .map((tab) => {
      const url = String(tab.url || "");
      let score = scoreQianchuanTab(tab);
      if (url.includes("material")) score += 80;
      if (url.includes("tb%22%3A%22data") || url.includes("uni_task_center")) score += 20;
      return { tab, url, score };
    })
    .sort((a, b) => b.score - a.score);
  for (const item of detailTabs) {
    const url = materialUrlFromSource(item.url, accountId);
    if (url) return { url, tab: item.tab };
  }
  return { url: buildDetailUrl(accountId), tab: null };
}

async function waitForMaterials(client, timeoutMs = 8000) {
  const startedAt = Date.now();
  let last = null;
  const expression = buildExtractMaterialsExpression();
  while (Date.now() - startedAt < timeoutMs) {
    last = await evaluate(client, expression).catch((error) => ({ ok: false, error: error.message }));
    if (last?.ok) return last;
    await sleep(500);
  }
  return last || { ok: false, error: "material_timeout" };
}

async function ensureMaterialTab(cdpUrl, accountId) {
  const tabs = await listTabs(cdpUrl);
  const target = buildMaterialUrlFromTabs(accountId, tabs);
  const tab = target.tab?.webSocketDebuggerUrl ? target.tab : await openTab(cdpUrl, target.url);
  return { tab, url: target.url };
}

function dedupeMaterials(items = []) {
  const map = new Map();
  items.forEach((item) => {
    const id = String(item.materialId || item["素材ID"] || "").trim();
    if (!id) return;
    map.set(id, { ...(map.get(id) || {}), ...item, materialId: id, "素材ID": id });
  });
  return Array.from(map.values());
}

async function runMaterialCollector(options = {}) {
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const accountId = options.accountId || process.env.QIANCHUAN_ACCOUNT_ID || "";
  const maxPages = Math.max(1, Math.min(Number(options.maxPages || 30), 60));
  const startedAt = Date.now();
  let client = null;
  const pages = [];
  const warnings = [];
  try {
    const { tab, url } = await ensureMaterialTab(cdpUrl, accountId);
    client = connect(tab.webSocketDebuggerUrl);
    await client.send("Runtime.enable").catch(() => null);
    await client.send("Page.enable").catch(() => null);
    if (!String(tab.url || "").includes("material")) {
      await client.send("Page.navigate", { url }).catch(() => null);
      await sleep(1800);
    }
    await randomDelay();
    const materialTab = await evaluate(client, buildEnsureMaterialTabExpression()).catch((error) => ({ ok: false, error: error.message }));
    await sleep(1500);
    await evaluate(client, buildMaterialPrepareExpression()).catch(() => null);
    let first = await waitForMaterials(client, 8000);
    let reloaded = false;
    if (!first?.ok) {
      reloaded = true;
      await client.send("Page.reload", { ignoreCache: true }).catch(() => null);
      await sleep(1800);
      await evaluate(client, buildEnsureMaterialTabExpression()).catch(() => null);
      await sleep(1500);
      first = await waitForMaterials(client, 8000);
    }
    if (!first?.ok) {
      return {
        ok: false,
        status: "skipped",
        error: first?.error || "material_timeout_after_reload",
        startedAt,
        finishedAt: Date.now(),
        reloaded,
        materialTab,
        first,
      };
    }
    const sortConversion = await evaluate(client, buildHorizontalScrollExpression()).catch((error) => ({ error: error.message }));
    await sleep(500);
    const conversionSort = await evaluate(client, buildSortConversionExpression()).catch((error) => ({ ok: false, error: error.message }));
    if (!conversionSort?.ok) warnings.push(conversionSort?.error || "conversion_sort_failed");
    await sleep(conversionSort?.ok ? 1200 : 300);

    let current = await waitForMaterials(client, 8000);
    let materials = [];
    for (let pageIndex = 1; pageIndex <= maxPages; pageIndex += 1) {
      if (!current?.ok) break;
      pages.push({
        page: pageIndex,
        count: current.materials?.length || 0,
        rowCount: current.rowCount || 0,
        headerCells: current.headerCells || [],
        url: current.url,
      });
      materials.push(...(current.materials || []));
      const beforeIds = new Set((current.materials || []).map((item) => item.materialId).filter(Boolean));
      const next = await evaluate(client, buildNextPageExpression()).catch((error) => ({ ok: false, error: error.message }));
      if (!next?.ok || !next.hasNext) break;
      await sleep(1300);
      current = await waitForMaterials(client, 8000);
      const afterIds = new Set((current?.materials || []).map((item) => item.materialId).filter(Boolean));
      const same = beforeIds.size === afterIds.size && Array.from(beforeIds).every((id) => afterIds.has(id));
      if (same) {
        warnings.push("next_page_no_change");
        break;
      }
    }
    materials = dedupeMaterials(materials);
    const cvrValues = materials.map((item) => num(item.cvr)).filter(Number.isFinite);
    const ctrValues = materials.map((item) => num(item.ctr)).filter(Number.isFinite);
    return {
      ok: true,
      status: "ok",
      startedAt,
      finishedAt: Date.now(),
      reloaded,
      materialTab,
      sortConversion,
      conversionSort,
      pages,
      warnings,
      total: materials.length,
      materials,
      meta: {
        source: "material_table_dom",
        accountId,
        collectedAt: Date.now(),
        pageCount: pages.length,
        avgCtr: ctrValues.length ? money(ctrValues.reduce((sum, value) => sum + value, 0) / ctrValues.length) : null,
        avgCvr: cvrValues.length ? money(cvrValues.reduce((sum, value) => sum + value, 0) / cvrValues.length) : null,
        highCvrThreshold: cvrValues.length ? money(cvrValues.reduce((sum, value) => sum + value, 0) / cvrValues.length) : null,
      },
    };
  } catch (error) {
    return { ok: false, status: "error", error: error.message, startedAt, finishedAt: Date.now(), pages, warnings };
  } finally {
    if (client) client.close();
  }
}

module.exports = { runMaterialCollector };
