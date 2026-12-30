const { DEFAULT_CDP_URL, connect } = require("./cdp-client");
const { ensureBoardTab } = require("./board-tab");
const { cleanText } = require("../lib/metrics");
const { sleep, randomDelay, evaluate } = require("./collector-runtime");
const { buildBoardExpression } = require("./expressions/board");

async function waitForBoard(client, timeoutMs = 8000) {
  const startedAt = Date.now();
  let last = null;
  const expression = buildBoardExpression();
  while (Date.now() - startedAt < timeoutMs) {
    last = await evaluate(client, expression).catch((error) => ({ ok: false, error: error.message }));
    if (last?.ok) return last;
    await sleep(500);
  }
  return last || { ok: false, error: "board_timeout" };
}

async function runBoardCollector(options = {}) {
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const accountId = options.accountId || process.env.QIANCHUAN_ACCOUNT_ID || "";
  const startedAt = Date.now();
  let client = null;
  try {
    const tab = await ensureBoardTab(cdpUrl, accountId);
    client = connect(tab.webSocketDebuggerUrl);
    await client.send("Runtime.enable").catch(() => null);
    await client.send("Page.enable").catch(() => null);
    await randomDelay();
    let page = await waitForBoard(client, 12000);
    let reloaded = false;
    if (!page?.ok) {
      reloaded = true;
      await client.send("Page.reload", { ignoreCache: true }).catch(() => null);
      await sleep(1500);
      await randomDelay();
      page = await waitForBoard(client, 12000);
    }
    if (!page?.ok) {
      return {
        ok: false,
        status: "skipped",
        error: "board_timeout_after_reload",
        startedAt,
        finishedAt: Date.now(),
        reloaded,
        page,
      };
    }
    return {
      ok: true,
      status: "ok",
      startedAt,
      finishedAt: Date.now(),
      reloaded,
      metrics: page.metrics || {},
      page: {
        title: page.title || tab.title || "",
        url: page.url || tab.url || "",
        hints: page.hints || [],
        textSample: cleanText(page.textSample || "").slice(0, 500),
      },
    };
  } catch (error) {
    return { ok: false, status: "error", error: error.message, startedAt, finishedAt: Date.now() };
  } finally {
    if (client) client.close();
  }
}

module.exports = { runBoardCollector };
