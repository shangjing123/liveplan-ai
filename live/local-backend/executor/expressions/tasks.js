function buildExtractTasksExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const num = (value) => {
      const raw = String(value || "");
      const normalized = raw.replaceAll(",", "");
      const match = normalized.match(/-?\\d+(?:\\.\\d+)?/);
      if (!match) return null;
      const parsed = parseFloat(match[0]);
      if (!Number.isFinite(parsed)) return null;
      const unitText = normalized.slice(match.index, match.index + match[0].length + 4);
      return /万/.test(unitText) ? parsed * 10000 : parsed;
    };
    const looksLikeDate = (value) => Number.isFinite(value) && value >= 20000101 && value <= 20991231;
    const headers = Array.from(document.querySelectorAll("th,[role='columnheader'],.arco-table-th,.semi-table-header-cell,.byted-table-header-cell"))
      .map((node) => clean(node.innerText || node.textContent || ""))
      .filter(Boolean);
    const spendBudgetOf = (items) => {
      for (const item of items) {
        const raw = String(item || "").replaceAll(",", "");
        const match = raw.match(/(-?\\d+(?:\\.\\d+)?)\\s*\\/\\s*(-?\\d+(?:\\.\\d+)?)/);
        if (!match) continue;
        const spend = parseFloat(match[1]);
        const budget = parseFloat(match[2]);
        return {
          spend: Number.isFinite(spend) ? spend : null,
          budget: Number.isFinite(budget) ? budget : null,
        };
      }
      return {};
    };
    const taskCenterMetricsOf = (items) => {
      const metricAt = (labels) => {
        for (const label of labels) {
          const index = headers.findIndex((header) => header.includes(label));
          const value = index >= 0 ? num(items[index]) : null;
          if (Number.isFinite(value)) return value;
        }
        return null;
      };
      const statusIndex = items.findIndex((item) => /(调控中|调控结束|已暂停|已结束|进行中|审核|暂停)/.test(item));
      const createdIndex = items.findIndex((item) => /20\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}/.test(item));
      const budget = metricAt(["调控预算"]) ?? (statusIndex >= 0 ? num(items[statusIndex + 1]) : null);
      const tail = createdIndex >= 0
        ? items.slice(createdIndex + 1).map(num).filter((value) => Number.isFinite(value) && !looksLikeDate(value))
        : [];
      return {
        budget: Number.isFinite(budget) && !looksLikeDate(budget) ? budget : null,
        dealAmount: metricAt(["调控成交金额"]) ?? tail[1] ?? null,
        roi: metricAt(["调控支付ROI", "支付ROI目标", "综合ROI目标"]) ?? tail[2] ?? null,
        spend: metricAt(["调控消耗"]) ?? tail[0] ?? null,
        controlClick: metricAt(["调控点击次数", "点击次数"]) ?? null,
        controlImpression: metricAt(["调控展示次数", "展示次数"]) ?? null,
      };
    };
    const taskTypeOf = (text) => {
      if (/一键调速|一键起量|起量/.test(text)) return "oneClickLift";
      if (/控成本|成本调控/.test(text)) return "materialCostControl";
      if (/画面追投|放量追投|素材追投|追投/.test(text)) return "materialBoost";
      return "unknown";
    };
    const readRow = (row) => {
      const cells = Array.from(row.querySelectorAll("td,[role='cell'],.arco-table-td,.semi-table-cell,.byted-table-cell"))
        .map((cell) => clean(cell.innerText || cell.textContent || ""))
        .filter(Boolean);
      const text = clean(cells.length ? cells.join(" ") : (row.innerText || row.textContent || ""));
      if (!text || text.length < 20) return null;
      if (!/(调控中|已暂停|已结束|进行中|预算|ROI|追投|起量|控成本)/.test(text)) return null;
      if (/->|→|调控状态[：:]|操作内容[：:]/.test(text)) return null;
      if (/首页\\s*乘方|千川可用余额|千川日预算|授权待处理|计划ID[：:]?\\s*\\d{8,}|抖音号ID[：:]?\\s*\\d{8,}/.test(text) && !/^20\\d{6}_/.test(text)) return null;
      const taskIdText = text.replace(/素材ID[：:]?\\s*\\d{8,}/g, "");
      const idMatch = taskIdText.match(/(?:任务ID|ID)[：:]?\\s*(\\d{8,})/);
      const taskId = idMatch?.[1] || "";
      if (!taskId) return null;
      const taskType = taskTypeOf(text);
      const status = cells.find((item) => /(调控中|调控结束|已暂停|已结束|进行中|审核|暂停)/.test(item)) || "";
      const numeric = cells.map(num).filter((value) => Number.isFinite(value));
      const name = cells.find((item) => item.includes(taskId)) || cells[0] || taskId;
      const spendBudget = spendBudgetOf(cells);
      const taskCenterMetrics = taskCenterMetricsOf(cells);
      const budget = taskCenterMetrics.budget ?? spendBudget.budget ?? numeric.find((value) => value > 0 && !looksLikeDate(value) && value < 1000000) ?? null;
      const spend = taskCenterMetrics.spend ?? spendBudget.spend ?? numeric.slice().reverse().find((value) => value >= 0 && !looksLikeDate(value)) ?? null;
      const roiCandidates = numeric.filter((value) => value >= 0 && value <= 1000);
      const roi = taskCenterMetrics.roi ?? (roiCandidates.length ? roiCandidates[Math.max(0, roiCandidates.length - 3)] : null);
      const dealAmount = taskCenterMetrics.dealAmount ?? numeric.find((value) => Number.isFinite(value) && value > Math.max(Number(spend || 0), Number(budget || 0))) ?? null;
      return {
        taskId,
        taskName: name,
        taskType,
        status,
        budget,
        roi,
        spend,
        dealAmount,
        controlClick: taskCenterMetrics.controlClick,
        controlImpression: taskCenterMetrics.controlImpression,
        rawText: text.slice(0, 700),
      };
    };
    const bodyText = clean(document.body?.innerText || "");
    const rows = Array.from(document.querySelectorAll("tr,[role='row'],.arco-table-tr,.semi-table-row,.byted-table-row"));
    const dataRows = rows.filter((row) => {
      const cells = row.querySelectorAll("td,[role='cell'],.arco-table-td,.semi-table-cell,.byted-table-cell");
      return cells.length > 0 && clean(row.innerText || row.textContent || "").length > 0;
    });
    const tasks = rows.map(readRow).filter(Boolean);
    const seen = new Set();
    const unique = [];
    for (const task of tasks) {
      if (seen.has(task.taskId)) continue;
      seen.add(task.taskId);
      unique.push(task);
    }
    const taskCenterUrl = /qianchuan\\.jinritemai\\.com\\/uni-prom\\/detail/.test(location.href) && location.href.includes("uni_task_center");
    const taskHeaders = /任务名称|调控状态|调控预算|调控消耗|综合ROI目标|支付ROI目标/.test(bodyText);
    const tableContainer = Array.from(document.querySelectorAll("table,[role='table'],.arco-table,.semi-table,.byted-table,[class*='table']"))
      .some((el) => isVisible(el));
    const loadingVisible = Array.from(document.querySelectorAll("[class*='loading'],[class*='Loading'],[class*='spin'],[class*='Spin'],[aria-busy='true']"))
      .some((el) => {
        const marker = String(el.className || "") + " " + clean(el.innerText || el.textContent || el.getAttribute("aria-label") || "");
        return isVisible(el) && (el.getAttribute("aria-busy") === "true" || /加载|loading|spin/i.test(marker));
      });
    const emptyState = /共\\s*0\\s*条|暂无数据|暂无任务|未找到任务|哎呀|没有.*任务|还没有|空空|no\\s*data|no\\s*task|empty/i.test(bodyText);
    const tableReady = taskCenterUrl && document.readyState === "complete" && taskHeaders && tableContainer;
    return {
      // A row from the old SPA view is not enough: require the task-center URL,
      // a visible task table and its header before accepting a snapshot.
      ok: tableReady && !loadingVisible && unique.length > 0,
      title: document.title,
      url: location.href,
      rowCount: rows.length,
      dataRowCount: dataRows.length,
      taskRowCount: unique.length,
      tableReady,
      taskCenterUrl,
      taskHeaders,
      tableContainer,
      loadingVisible,
      emptyState,
      firstTaskName: unique[0]?.taskName || "",
      tasks: unique.slice(0, 100),
      textSample: bodyText.slice(0, 2500),
    };
  })()`;
}

function buildClickTabExpression(tabKind) {
  const wanted = tabKind === "oneclick"
    ? ["一键起量", "一键调速"]
    : ["素材追投", "放量追投", "画面追投", "控成本追投"];
  const avoid = tabKind === "oneclick"
    ? ["素材追投", "放量追投", "画面追投", "控成本追投"]
    : ["一键起量", "一键调速"];
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const wanted = ${JSON.stringify(wanted)};
    const avoid = ${JSON.stringify(avoid)};
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const clickableOf = (el) => {
      const ownText = clean(el.innerText || el.textContent || "");
      const closest = el.closest("button,[role='tab'],[role='button'],a,.semi-tabs-tab,.semi-segmented-item,.arco-tabs-header-title,.arco-radio-button,.ovui-radio-item,.oc-radio-item");
      const closestText = clean(closest?.innerText || closest?.textContent || "");
      if (closest && avoid.some((item) => closestText.includes(item)) && !avoid.some((item) => ownText.includes(item))) return el;
      return closest || el;
    };
    const candidates = Array.from(document.querySelectorAll("button,[role='tab'],[role='button'],a,span,div"))
      .filter((el) => {
        const text = clean(el.innerText || el.textContent || "");
        if (!text || text.length > 48) return false;
        if (!wanted.some((item) => text.includes(item))) return false;
        if (avoid.some((item) => text.includes(item))) return false;
        return isVisible(el);
      })
      .map((el) => {
        const node = clickableOf(el);
        const text = clean(node.innerText || node.textContent || el.innerText || el.textContent || "");
        const rect = node.getBoundingClientRect();
        const cls = String(node.className || "") + " " + String(el.className || "");
        let score = 0;
        if (node.getAttribute("role") === "tab") score += 70;
        if (node.tagName === "BUTTON") score += 55;
        if (/tabs|tab|segmented|radio|filter|筛选|类型|ovui-radio|oc-radio/.test(cls)) score += 45;
        if (wanted.some((item) => text === item)) score += 140;
        else if (wanted.some((item) => text.startsWith(item))) score += 80;
        if (avoid.some((item) => text.includes(item))) score -= 160;
        if (node.closest("tr,tbody,table")) score -= 120;
        if (/ID[：:]?\\s*\\d{8,}|预算|ROI|消耗|成交/.test(text)) score -= 100;
        return { node, text: text.slice(0, 80), score, top: Math.round(rect.top) };
      })
      .sort((a, b) => b.score - a.score);
    const target = candidates[0];
    if (!target) return { ok: false, error: "tab_not_found", tabKind: ${JSON.stringify(tabKind)} };
    target.node.scrollIntoView({ block: "center", inline: "center" });
    target.node.click();
    return { ok: true, tabKind: ${JSON.stringify(tabKind)}, text: target.text, score: target.score, candidates: candidates.slice(0, 5).map((item) => ({ text: item.text, score: item.score, top: item.top })) };
  })()`;
}

function buildTaskTabReadyExpression(tabKind) {
  const wanted = tabKind === "oneclick"
    ? ["一键起量", "一键调速"]
    : ["素材追投", "放量追投", "画面追投", "控成本追投"];
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const wanted = ${JSON.stringify(wanted)};
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const candidates = Array.from(document.querySelectorAll("button,[role='tab'],[role='button'],a,.semi-tabs-tab,.semi-segmented-item,.arco-tabs-header-title,.arco-radio-button,.ovui-radio-item,.oc-radio-item"))
      .filter((el) => isVisible(el))
      .map((el) => {
        const text = clean(el.innerText || el.textContent || "");
        const cls = String(el.className || "");
        const selected = el.getAttribute("aria-selected") === "true" || /(?:^|\\s)(?:active|selected|checked)(?:\\s|$)/i.test(cls);
        return { text, selected, wanted: wanted.some((item) => text.includes(item)) };
      })
      .filter((item) => item.text && item.text.length <= 48);
    const selectionSupported = candidates.some((item) => item.selected);
    const activeWanted = candidates.some((item) => item.wanted && item.selected);
    const bodyText = clean(document.body?.innerText || "");
    const tableLoaded = /任务名称|调控状态|调控预算|调控消耗/.test(bodyText);
    return {
      ok: tableLoaded && (!selectionSupported || activeWanted),
      tableLoaded,
      selectionSupported,
      activeWanted,
      tabKind: ${JSON.stringify(tabKind)},
    };
  })()`;
}

function buildClickControlTabExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
    };
    const clickableOf = (el) => el.closest("button,[role='tab'],[role='button'],a,.semi-tabs-tab,.arco-tabs-header-title") || el;
    const candidates = Array.from(document.querySelectorAll("button,[role='tab'],[role='button'],a,span,div"))
      .filter((el) => {
        const text = clean(el.innerText || el.textContent || "");
        if (text !== "调控") return false;
        if (!isVisible(el)) return false;
        return true;
      })
      .map((el) => {
        const node = clickableOf(el);
        const rect = node.getBoundingClientRect();
        const cls = String(node.className || "") + " " + String(el.className || "");
        let score = 0;
        if (node.getAttribute("role") === "tab") score += 70;
        if (/tabs|tab|header/.test(cls)) score += 40;
        if (rect.top > 200) score -= 80;
        if (node.closest("tr,tbody,table")) score -= 150;
        return { node, score, top: Math.round(rect.top), text: clean(node.innerText || node.textContent || "调控") };
      })
      .sort((a, b) => b.score - a.score);
    const target = candidates[0];
    if (!target) return { ok: false, error: "control_tab_not_found" };
    target.node.scrollIntoView({ block: "center", inline: "center" });
    target.node.click();
    return { ok: true, text: target.text, score: target.score, top: target.top };
  })()`;
}

function buildFindTaskExpression(taskId, step) {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const num = (value) => {
      const match = String(value || "").replaceAll(",", "").match(/-?\\d+(?:\\.\\d+)?/);
      if (!match) return null;
      const parsed = parseFloat(match[0]);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const looksLikeDate = (value) => Number.isFinite(value) && value >= 20000101 && value <= 20991231;
    const headers = Array.from(document.querySelectorAll("th,[role='columnheader'],.arco-table-th,.semi-table-header-cell,.byted-table-header-cell"))
      .map((node) => clean(node.innerText || node.textContent || ""))
      .filter(Boolean);
    const spendBudgetOf = (items) => {
      for (const item of items) {
        const raw = String(item || "").replaceAll(",", "");
        const match = raw.match(/(-?\\d+(?:\\.\\d+)?)\\s*\\/\\s*(-?\\d+(?:\\.\\d+)?)/);
        if (!match) continue;
        const spend = parseFloat(match[1]);
        const budget = parseFloat(match[2]);
        return {
          spend: Number.isFinite(spend) ? spend : null,
          budget: Number.isFinite(budget) ? budget : null,
        };
      }
      return {};
    };
    const taskCenterMetricsOf = (items) => {
      const metricAt = (labels) => {
        for (const label of labels) {
          const index = headers.findIndex((header) => header.includes(label));
          const value = index >= 0 ? num(items[index]) : null;
          if (Number.isFinite(value)) return value;
        }
        return null;
      };
      const statusIndex = items.findIndex((item) => /(调控中|调控结束|已暂停|已结束|进行中|审核|暂停|开启)/.test(item));
      const createdIndex = items.findIndex((item) => /20\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}/.test(item));
      const budget = metricAt(["调控预算"]) ?? (statusIndex >= 0 ? num(items[statusIndex + 1]) : null);
      const tail = createdIndex >= 0
        ? items.slice(createdIndex + 1).map(num).filter((value) => Number.isFinite(value) && !looksLikeDate(value))
        : [];
      return {
        budget: Number.isFinite(budget) && !looksLikeDate(budget) ? budget : null,
        dealAmount: metricAt(["调控成交金额"]) ?? tail[1] ?? null,
        roi: metricAt(["调控支付ROI", "支付ROI目标", "综合ROI目标"]) ?? tail[2] ?? null,
        spend: metricAt(["调控消耗"]) ?? tail[0] ?? null,
        controlClick: metricAt(["调控点击次数", "点击次数"]) ?? null,
        controlImpression: metricAt(["调控展示次数", "展示次数"]) ?? null,
      };
    };
    const taskId = ${JSON.stringify(String(taskId || ""))};
    const rows = Array.from(document.querySelectorAll("tr,[role='row'],.arco-table-tr,.semi-table-row,.byted-table-row"));
    const matched = rows.map((row) => {
      const cells = Array.from(row.querySelectorAll("td,[role='cell'],.arco-table-td,.semi-table-cell,.byted-table-cell"))
        .map((cell) => clean(cell.innerText || cell.textContent || ""))
        .filter(Boolean);
      const text = clean(cells.length ? cells.join(" ") : (row.innerText || row.textContent || ""));
      if (!text.includes(taskId)) return null;
      const numeric = cells.map(num).filter((value) => Number.isFinite(value));
      const ids = Array.from(new Set((text.match(/\\b\\d{12,}\\b/g) || []).filter((id) => id !== taskId))).slice(0, 20);
      const status = cells.find((item) => /(调控中|调控结束|已暂停|已结束|进行中|审核|暂停|开启)/.test(item)) || "";
      const spendBudget = spendBudgetOf(cells);
      const taskCenterMetrics = taskCenterMetricsOf(cells);
      const budget = taskCenterMetrics.budget ?? spendBudget.budget ?? numeric.find((value) => value > 0 && !looksLikeDate(value) && value < 1000000) ?? null;
      const spend = taskCenterMetrics.spend ?? spendBudget.spend ?? numeric.slice().reverse().find((value) => value >= 0 && !looksLikeDate(value)) ?? null;
      const roi = taskCenterMetrics.roi ?? numeric.filter((value) => value >= 0 && value <= 1000).at(-3) ?? null;
      const dealAmount = taskCenterMetrics.dealAmount ?? numeric.find((value) => value > Math.max(Number(spend || 0), Number(budget || 0))) ?? null;
      const durationText = cells.find((item) => /小时|分钟|天/.test(item)) || "";
      return {
        ok: true,
        taskId,
        step: ${JSON.stringify(step)},
        status,
        budget,
        duration: durationText,
        roi,
        spend,
        dealAmount,
        controlClick: taskCenterMetrics.controlClick,
        controlImpression: taskCenterMetrics.controlImpression,
        materialIds: ids,
        rawText: text.slice(0, 700),
      };
    }).filter(Boolean);
    return {
      ok: matched.length > 0,
      taskId,
      step: ${JSON.stringify(step)},
      rowCount: rows.length,
      matched: matched.slice(0, 3),
      textSample: clean(document.body?.innerText || "").slice(0, 2500),
    };
  })()`;
}

function buildTaskCenterLocationExpression(accountId) {
  return `(() => {
    const url = location.href;
    const matchesTaskCenter = /qianchuan\\.jinritemai\\.com\\/uni-prom\\/detail/.test(url) && url.includes("uni_task_center");
    const matchesAccount = !${JSON.stringify(String(accountId || ""))} || url.includes("aavid=${encodeURIComponent(String(accountId || ""))}");
    return {
      ok: matchesTaskCenter && matchesAccount && document.readyState === "complete",
      url,
      readyState: document.readyState,
      matchesTaskCenter,
      matchesAccount,
    };
  })()`;
}

module.exports = {
  buildExtractTasksExpression,
  buildClickTabExpression,
  buildTaskTabReadyExpression,
  buildClickControlTabExpression,
  buildFindTaskExpression,
  buildTaskCenterLocationExpression,
};
