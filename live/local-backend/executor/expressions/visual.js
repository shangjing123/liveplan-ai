function buildPageProbeExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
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
    const money = (value) => Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
    const typeOf = (text) => {
      if (/一键调速|一键起量|起量/.test(text)) return "oneClickLift";
      if (/控成本|成本调控/.test(text)) return "materialCostControl";
      if (/画面追投|放量追投|素材追投|追投/.test(text)) return "materialBoost";
      return "";
    };
    const typeLabel = (type) => ({
      oneClickLift: "一键起量",
      materialCostControl: "素材控成本",
      materialBoost: "素材放量/追投",
    }[type] || "未知调控");
    const readCell = (cells, index) => clean(cells[index]?.innerText || cells[index]?.textContent || "");
    const parseTaskFromText = (text, cellTexts = []) => {
      text = clean(text);
      if (!/(调控中|已暂停|已结束|进行中|预算|ROI|追投|起量|控成本)/.test(text)) return null;
      // 排除操作日志行：含 "->"、"调控状态："、"操作内容：" 的是日志，不是任务
      if (/->|→|调控状态[：:]|操作内容[：:]/.test(text)) return null;
      if (/首页\\s*乘方|千川可用余额|千川日预算|授权待处理|计划ID[：:]?\\s*\\d{8,}|抖音号ID[：:]?\\s*\\d{8,}/.test(text) && !/^20\\d{6}_/.test(text)) return null;
      const idMatch = text.match(/(?:任务ID|ID)[：:]?\\s*(\\d{8,})/);
      const type = typeOf(text);
      const sourceCells = cellTexts.length ? cellTexts : text.split(/\\s+/);
      const numeric = sourceCells.map(num).filter((value) => Number.isFinite(value));
      const status = cellTexts.find((item) => /(调控中|调控结束|已暂停|已结束|进行中|审核|暂停)/.test(item)) || "";
      const boostMethod = cellTexts.find((item) => /(画面追投|放量追投|一键起量|控成本|成本调控|智能调速|搜索)/.test(item)) || typeLabel(type);
      const isLift = type === "oneClickLift";
      const isCompact = isLift || sourceCells.length <= 12;
      const task = {
        name: isCompact ? (cellTexts[0] || "") : (cellTexts[1] || cellTexts[0] || ""),
        taskId: idMatch?.[1] || "",
        object: isCompact ? (cellTexts[1] || "") : (cellTexts[2] || ""),
        status,
        budget: isCompact ? num(sourceCells[3]) : num(sourceCells[4]),
        targetRoi: isCompact ? null : num(sourceCells[5]),
        payRoi: isCompact ? null : num(sourceCells[6]),
        bid: isCompact ? null : num(sourceCells[7]),
        duration: isCompact ? (sourceCells[4] || "") : (sourceCells[8] || ""),
        boostMethod: isCompact ? (sourceCells[2] || boostMethod) : boostMethod,
        createTime: isCompact ? (sourceCells[5] || "") : (sourceCells[10] || ""),
        spend: isCompact ? num(sourceCells[6]) : num(sourceCells[11]),
        dealAmount: isCompact ? num(sourceCells[7]) : num(sourceCells[12]),
        roi: isCompact ? num(sourceCells[8]) : num(sourceCells[13]),
        impressions: isCompact ? num(sourceCells[9]) : num(sourceCells[14]),
        clicks: isCompact ? num(sourceCells[10]) : num(sourceCells[15]),
        type: typeLabel(type),
        taskType: type || "unknown",
        rawText: text.slice(0, 500),
        numericFallback: numeric.slice(0, 8),
      };
      if (isLift) {
        const liftMatch = text.match(/(.+?ID[：:]?\\s*\\d{8,})\\s+(调控中|调控结束[^\\d]*|已暂停|已结束|进行中)?\\s*一键起量\\s*(.*?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(.*?)\\s+(\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)/);
        if (liftMatch) {
          task.name = clean(liftMatch[1]);
          task.status = clean(liftMatch[2] || task.status);
          task.object = clean(liftMatch[3] || task.object);
          task.budget = num(liftMatch[4]);
          task.duration = clean(liftMatch[5] + " " + liftMatch[6]);
          task.createTime = clean(liftMatch[7]);
          task.spend = num(liftMatch[8]);
          task.dealAmount = num(liftMatch[9]);
          task.roi = num(liftMatch[10]);
          task.impressions = num(liftMatch[11]);
          task.clicks = num(liftMatch[12]);
          task.boostMethod = "一键起量";
        }
      }
      const materialMatch = text.match(/(.+?ID[：:]?\\s*\\d{8,})\\s+(.*?)\\s+(调控中(?:\\s*审核建议)?|调控结束|已暂停|已结束|进行中)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(?:-|\\d[\\d,]*(?:\\.\\d+)?)\\s+(?:-|\\d[\\d,]*(?:\\.\\d+)?)\\s+(?:-|\\d[\\d,]*(?:\\.\\d+)?)\\s+(.*?)\\s+(画面追投|放量追投|控成本追投|素材追投|控成本)\\s+(\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)/);
      if ((type === "materialBoost" || type === "materialCostControl") && materialMatch) {
        task.name = clean(materialMatch[1]);
        task.object = clean(materialMatch[2] || task.object);
        task.status = clean(materialMatch[3] || task.status);
        task.budget = num(materialMatch[4]);
        task.duration = clean(materialMatch[5] || task.duration);
        task.boostMethod = clean(materialMatch[6] || task.boostMethod);
        task.createTime = clean(materialMatch[7]);
        task.spend = num(materialMatch[8]);
        task.dealAmount = num(materialMatch[9]);
        task.roi = num(materialMatch[10]);
        task.impressions = num(materialMatch[11]);
        task.clicks = num(materialMatch[12]);
      }
      if (!task.taskId || !type) return null;
      // 再次确认：任务行的 ROI 必须是数字，操作日志行的 ROI 列通常是空/None
      if (!Number.isFinite(task.roi) && !Number.isFinite(task.spend)) return null;
      return task;
    };
    const rowTasks = Array.from(document.querySelectorAll("tr")).map((row) => {
      const cells = Array.from(row.querySelectorAll("td"));
      if (cells.length < 4) return null;
      const cellTexts = cells.map((cell) => clean(cell.innerText || cell.textContent || ""));
      return parseTaskFromText(clean(cellTexts.join(" ")), cellTexts);
    }).filter(Boolean);
    const textTasks = Array.from(document.querySelectorAll("div,section,article,li,[role='row'],[role='listitem']"))
      .map((el) => clean(el.innerText || el.textContent || ""))
      .filter((text) => text
        && text.length >= 60
        && text.length <= 900
        && /(?:任务ID|ID)[：:]?\\s*\\d{8,}/.test(text)
        && /(一键起量|一键调速|素材追投|放量追投|画面追投|控成本追投)/.test(text)
        && !(/首页\\s*乘方|千川可用余额|千川日预算|授权待处理|计划ID[：:]?\\s*\\d{8,}|抖音号ID[：:]?\\s*\\d{8,}/.test(text) && !/^20\\d{6}_/.test(text)))
      .map((text) => parseTaskFromText(text))
      .filter(Boolean);

    const unique = [];
    const seen = new Set();
    [...rowTasks, ...textTasks].forEach((task) => {
      const key = task.taskId || task.name + task.rawText.slice(0, 40);
      if (seen.has(key)) return;
      seen.add(key);
      unique.push(task);
    });

    const cellSelector = "th,td,[role='columnheader'],[role='cell'],.arco-table-th,.arco-table-td,.semi-table-cell,.byted-table-cell";
    const rowSelector = "tr,[role='row'],.arco-table-tr,.semi-table-row,.byted-table-row";
    const cellsOf = (row) => {
      const cells = Array.from(row.querySelectorAll(cellSelector));
      return cells
        .filter((cell) => !cells.some((other) => other !== cell && other.contains(cell)))
        .map((cell) => clean(cell.innerText || cell.textContent || ""))
        .filter(Boolean);
    };
    const baseSpendLabelScore = (label) => {
      const value = clean(label).replace(/\\s+/g, "");
      if (!value) return 0;
      if (/整体|综合|追投|调控|成交|订单|成本|ROI|GPM|预算/.test(value)) return 0;
      if (value === "基础消耗") return 100;
      if (value.includes("基础消耗")) return 90;
      if (value === "消耗") return 70;
      if (/^消耗\\(.*\\)$/.test(value)) return 65;
      return 0;
    };
    const extractPlanBaseSpend = () => {
      const inlineBodies = Array.from(document.querySelectorAll(".ovui-table__body-wrapper,.ovui-table__body,[class*='table__body'],[class*='table-body'],[class*='body-wrapper']"));
      for (const body of inlineBodies) {
        const bodyText = clean(body.innerText || body.textContent || "");
        if (!/基础/.test(bodyText) || !/投放中|直播大屏|乘方投放|综合ROI|整体消耗/.test(bodyText)) continue;
        const match = bodyText.match(/(?:^|\\s)基础\\s+(-?\\d[\\d,]*(?:\\.\\d+)?)(?=\\s|$)/);
        const value = money(num(match?.[1]));
        if (Number.isFinite(value) && value > 0) {
          return {
            baseSpend: value,
            baseSpendSource: "plan_table_dom",
            baseSpendRows: 1,
            baseSpendColumn: "基础",
            rowSamples: [{ value, text: bodyText.slice(0, 180), cellText: match[1] }],
            headers: [],
          };
        }
      }
      const rows = Array.from(document.querySelectorAll(rowSelector));
      const candidates = [];
      rows.forEach((row, rowIndex) => {
        const cells = cellsOf(row);
        cells.forEach((label, cellIndex) => {
          const score = baseSpendLabelScore(label);
          if (score > 0) candidates.push({ rowIndex, cellIndex, score, label, headers: cells.slice(0, 24) });
        });
      });
      candidates.sort((a, b) => b.score - a.score);
      for (const candidate of candidates.slice(0, 4)) {
        const values = [];
        const totals = [];
        for (let index = candidate.rowIndex + 1; index < rows.length; index += 1) {
          const cells = cellsOf(rows[index]);
          if (cells.length <= candidate.cellIndex) continue;
          const rowText = clean(cells.join(" "));
          if (!rowText || /基础消耗|^消耗$|计划名称|投放内容|广告组|操作/.test(rowText)) continue;
          const value = money(num(cells[candidate.cellIndex]));
          if (!Number.isFinite(value) || value <= 0) continue;
          const item = {
            value,
            text: rowText.slice(0, 160),
            cellText: cells[candidate.cellIndex],
          };
          if (/合计|总计|汇总/.test(rowText)) totals.push(item);
          else values.push(item);
        }
        const chosenRows = totals.length ? totals.slice(0, 1) : values.slice(0, 80);
        const total = totals.length
          ? totals[0].value
          : money(chosenRows.reduce((sum, item) => sum + item.value, 0));
        if (Number.isFinite(total) && total > 0) {
          return {
            baseSpend: total,
            baseSpendSource: "plan_table_dom",
            baseSpendRows: chosenRows.length,
            baseSpendColumn: candidate.label,
            rowSamples: chosenRows.slice(0, 3),
            headers: candidate.headers,
          };
        }
      }
      return {};
    };
    const planMetrics = extractPlanBaseSpend();

    return {
      title: document.title,
      url: location.href,
      text: document.body?.innerText || "",
      tasks: unique.slice(0, 80),
      planMetrics,
    };
  })()`;
}

function buildInvestOverviewPrepareExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const touched = [];
    const candidates = Array.from(document.querySelectorAll("button,div,span,a,h1,h2,h3"))
      .filter((el) => /计划|投放列表|广告列表|基础消耗/.test(clean(el.innerText || el.textContent || "")));
    const target = candidates.find((el) => /计划|投放列表|广告列表/.test(clean(el.innerText || el.textContent || "")));
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "center", inline: "nearest" });
      touched.push({ tag: target.tagName, className: String(target.className || "").slice(0, 80), reason: "scroll_into_plan_area" });
    } else {
      window.scrollTo(0, Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0) * 0.7);
      touched.push({ tag: "WINDOW", reason: "scroll_window_down" });
    }

    const verticalContainers = Array.from(document.querySelectorAll("*"))
      .filter((el) => el && el.scrollHeight > el.clientHeight + 180 && el.clientHeight > 240)
      .sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))
      .slice(0, 8);
    verticalContainers.forEach((el) => {
      const before = el.scrollTop || 0;
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      if (max <= 0) return;
      el.scrollTop = Math.max(el.scrollTop || 0, Math.round(max * 0.72));
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      touched.push({
        tag: el.tagName,
        className: String(el.className || "").slice(0, 80),
        before,
        after: el.scrollTop,
        max,
        reason: "vertical",
      });
    });

    const horizontalContainers = Array.from(document.querySelectorAll("*"))
      .filter((el) => el && el.scrollWidth > el.clientWidth + 80 && el.clientWidth > 120);
    horizontalContainers.forEach((el) => {
      const before = el.scrollLeft || 0;
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      if (max <= 0) return;
      el.scrollLeft = max;
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      touched.push({
        tag: el.tagName,
        className: String(el.className || "").slice(0, 80),
        before,
        after: el.scrollLeft || max,
        max,
        reason: "horizontal",
      });
    });
    return { touched: touched.slice(0, 20) };
  })()`;
}

function buildTaskRoutePrepareExpression(route) {
  const wanted = route === "oneClickLift"
    ? ["一键起量", "一键调速"]
    : route === "materialBoost"
      ? ["素材追投", "放量追投", "画面追投"]
      : [];
  const avoid = route === "oneClickLift"
    ? ["素材追投", "放量追投", "画面追投"]
    : route === "materialBoost"
      ? ["一键起量", "一键调速"]
      : [];
  const pattern = wanted.join("|");
  if (!pattern) return "";
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const pattern = new RegExp(${JSON.stringify(pattern)});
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
    const activeOf = (el) => {
      const node = clickableOf(el);
      const className = String(node.className || "") + " " + String(el.className || "");
      return /active|selected|checked|current/.test(className) || node.getAttribute("aria-selected") === "true";
    };
    const candidates = Array.from(document.querySelectorAll("button,[role='tab'],[role='button'],a,span,div"))
      .filter((el) => {
        const text = clean(el.innerText || el.textContent || "");
        if (!text || text.length > 48 || !pattern.test(text)) return false;
        if (avoid.some((item) => text.includes(item))) return false;
        if (!isVisible(el)) return false;
        return true;
      })
      .map((el) => {
        const node = clickableOf(el);
        const text = clean(el.innerText || el.textContent || "");
        const nodeText = clean(node.innerText || node.textContent || text);
        const rect = node.getBoundingClientRect();
        const className = String(node.className || "") + " " + String(el.className || "");
        let score = 0;
        if (node.getAttribute("role") === "tab") score += 70;
        if (node.tagName === "BUTTON") score += 55;
        if (/tabs|tab|segmented|radio|filter|筛选|类型|ovui-radio|oc-radio/.test(className)) score += 45;
        if (wanted.some((item) => nodeText === item)) score += 140;
        else if (wanted.some((item) => nodeText.startsWith(item + " "))) score += 80;
        if (avoid.some((item) => nodeText.includes(item))) score -= 160;
        if (activeOf(el)) score += 25;
        if (rect.top >= 0 && rect.top < Math.max(window.innerHeight, 900)) score += 15;
        if (node.closest("tr,tbody,table")) score -= 120;
        if (/ID[：:]?\\s*\\d{8,}|预算|ROI|消耗|成交/.test(nodeText)) score -= 100;
        if (nodeText.length > 24) score -= 30;
        return { el: node, text: nodeText.slice(0, 80), score, top: Math.round(rect.top) };
      })
      .sort((a, b) => b.score - a.score);
    const target = candidates[0]?.el;
    if (!target) return { clicked: false, reason: "tab_not_found" };
    target.scrollIntoView({ block: "center", inline: "center" });
    target.click();
    return {
      clicked: true,
      route: ${JSON.stringify(route)},
      text: candidates[0].text,
      score: candidates[0].score,
      top: candidates[0].top,
      candidates: candidates.slice(0, 5).map((item) => ({ text: item.text, score: item.score, top: item.top })),
    };
  })()`;
}

module.exports = {
  buildPageProbeExpression,
  buildInvestOverviewPrepareExpression,
  buildTaskRoutePrepareExpression,
};
