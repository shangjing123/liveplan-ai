const { sleep, evaluateAsync: evaluate } = require("./collector-runtime");
const {
  buildDateProbeExpression,
  buildOpenDatePickerExpression,
  buildSelectTodayExpression,
} = require("./expressions/date-picker");

const DEFAULT_CDP_URL = "http://127.0.0.1:9222";

function shanghaiToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function withTodayDateRange(url, today) {
  try {
    const target = new URL(url);
    target.searchParams.set("dr", `${today},${today}`);
    return target.toString();
  } catch {
    return "";
  }
}

async function switchToTodayDate(client) {
  const today = shanghaiToday();
  const before = await evaluate(client, buildDateProbeExpression(today)).catch((error) => ({ ok: false, error: error.message }));
  if (!before?.ok) return { ok: false, skipped: true, reason: before?.error || "date_picker_not_found", today };
  if (before.rangeConfirmed && before.urlRangeConfirmed && !before.loading) {
    return { ok: true, changed: false, today, currentDate: before.currentDate, currentRange: [before.rangeStart, before.rangeEnd] };
  }

  const targetUrl = withTodayDateRange(before.url, today);
  if (targetUrl && !before.urlRangeConfirmed) {
    await client.send("Page.navigate", { url: targetUrl });
    const startedAt = Date.now();
    let last = null;
    while (Date.now() - startedAt < 12000) {
      last = await evaluate(client, buildDateProbeExpression(today)).catch((error) => ({ ok: false, error: error.message }));
      if (last?.rangeConfirmed && last?.urlRangeConfirmed && !last.loading) {
        return { ok: true, changed: true, method: "url", today, previousRange: [before.rangeStart, before.rangeEnd], currentRange: [last.rangeStart, last.rangeEnd] };
      }
      await sleep(300 + Math.floor(Math.random() * 201));
    }
  }

  const opened = await evaluate(client, buildOpenDatePickerExpression(today)).catch((error) => ({ ok: false, error: error.message }));
  if (!opened?.ok) return { ok: false, reason: opened?.error || "date_picker_open_failed", today };
  const startedAt = Date.now();
  let selected = [];
  while (Date.now() - startedAt < 6000 && selected.length < 2) {
    const next = await evaluate(client, buildSelectTodayExpression(today)).catch((error) => ({ ok: false, error: error.message }));
    if (next?.ok) selected.push(next);
    const probe = await evaluate(client, buildDateProbeExpression(today)).catch(() => null);
    if (probe?.rangeConfirmed && probe?.urlRangeConfirmed) break;
    await sleep(300 + Math.floor(Math.random() * 201));
  }
  if (!selected.length) return { ok: false, reason: "today_cell_timeout", today };
  let last = null;
  while (Date.now() - startedAt < 12000) {
    last = await evaluate(client, buildDateProbeExpression(today)).catch((error) => ({ ok: false, error: error.message }));
    if (last?.rangeConfirmed && last?.urlRangeConfirmed && !last.loading) {
      return { ok: true, changed: true, method: "picker_range", today, previousRange: [before.rangeStart, before.rangeEnd], currentRange: [last.rangeStart, last.rangeEnd] };
    }
    await sleep(300 + Math.floor(Math.random() * 201));
  }
  return { ok: false, reason: "date_range_unconfirmed", today, previousRange: [before.rangeStart, before.rangeEnd], currentRange: [last?.rangeStart || "", last?.rangeEnd || ""] };
}

async function listTabs(cdpUrl = DEFAULT_CDP_URL) {
  const response = await fetch(`${cdpUrl.replace(/\/$/, "")}/json/list`);
  if (!response.ok) throw new Error(`cdp_http_${response.status}`);
  return response.json();
}

function connect(wsUrl) {
  if (typeof WebSocket !== "function") throw new Error("node_websocket_unavailable");
  const socket = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const eventHandlers = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method) {
      const handlers = eventHandlers.get(message.method) || [];
      handlers.forEach((handler) => {
        try {
          handler(message.params || {});
        } catch {
          // CDP event handlers are best-effort observers; keep command replies flowing.
        }
      });
      return;
    }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message || "cdp_error"));
    else resolve(message.result || {});
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("cdp_socket_error")), { once: true });
  });

  async function send(method, params = {}) {
    await ready;
    const id = ++seq;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error(`cdp_timeout_${method}`));
      }, 8000);
    });
  }

  function on(method, handler) {
    const handlers = eventHandlers.get(method) || [];
    handlers.push(handler);
    eventHandlers.set(method, handlers);
    return () => {
      const next = (eventHandlers.get(method) || []).filter((item) => item !== handler);
      if (next.length) eventHandlers.set(method, next);
      else eventHandlers.delete(method);
    };
  }

  return { send, on, close: () => socket.close() };
}

function scoreQianchuanTab(tab) {
  const url = String(tab.url || "");
  const title = String(tab.title || "");
  let score = 0;
  if (tab.type === "page") score += 10;
  if (url.includes("qianchuan.jinritemai.com")) score += 20;
  if (url.includes("/board-next")) score += 80;
  if (title.includes("直播大屏")) score += 70;
  if (url.includes("/uni-prom/overall")) score += 30;
  if (url.includes("/uni-prom/detail")) score += 20;
  if (url.includes("aavid=")) score += 5;
  return score;
}

async function findQianchuanTab(cdpUrl) {
  const tabs = await listTabs(cdpUrl);
  const candidates = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com"))
    .map((tab) => ({ ...tab, captureScore: scoreQianchuanTab(tab) }))
    .sort((a, b) => b.captureScore - a.captureScore);
  return candidates[0] || null;
}

async function openTab(cdpUrl, url) {
  const base = cdpUrl.replace(/\/$/, "");
  const target = `${base}/json/new?${encodeURIComponent(url)}`;
  const response = await fetch(target, { method: "PUT" });
  if (!response.ok) throw new Error(`cdp_open_tab_http_${response.status}`);
  return response.json();
}

module.exports = { DEFAULT_CDP_URL, listTabs, findQianchuanTab, connect, scoreQianchuanTab, openTab, switchToTodayDate };
