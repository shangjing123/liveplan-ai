function buildOpenHourlyDetailExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const isBlueish = (el) => {
      const color = getComputedStyle(el).color || "";
      const match = color.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
      if (!match) return false;
      const [, r, g, b] = match.map(Number);
      return b > r + 20 || g > r + 20;
    };
    window.scrollTo(0, 0);
    const candidates = Array.from(document.querySelectorAll("a,button,[role='button'],span,div"))
      .filter((el) => {
        const text = clean(el.innerText || el.textContent || "");
        if (!text || text.length > 80) return false;
        if (!/直播间|直播大屏|修改直播规划|查看数据|数据详情|详情/.test(text)) return false;
        if (/所选周期|预估|减免|电商技术服务费|产品手册|投放锦囊|乘方掌量建议|了解详情|新建|创建|刷新|复制|帮助|设置|筛选/.test(text)) return false;
        if (!/^(直播大屏|修改直播规划)$/.test(text) && /素材|每日预算|综合ROI|投放中|投放状态|营销服务|调控工具/.test(text)) return false;
        if (!/^(直播大屏|修改直播规划)$/.test(text) && text.length > 36) return false;
        if (!visible(el)) return false;
        return true;
      })
      .map((el) => {
        const text = clean(el.innerText || el.textContent || "");
        let score = 0;
        if (/^直播大屏$/.test(text)) score += 220;
        if (/^修改直播规划$/.test(text)) score += 210;
        else if (/直播大屏/.test(text)) score += 90;
        if (/修改直播规划/.test(text)) score += 120;
        if (/直播间/.test(text)) score += 80;
        if (/详情|查看数据|数据详情/.test(text)) score += 25;
        if (el.tagName === "A") score += 30;
        if (el.tagName === "BUTTON") score += 12;
        if (isBlueish(el)) score += 35;
        if (el.closest("tr")) score += 35;
        if (clean(el.closest("tr")?.innerText || "").includes("投放中")) score += 20;
        if (text.length > 24) score -= 80;
        const rect = el.getBoundingClientRect();
        score += Math.max(0, 20 - Math.abs(rect.top - window.innerHeight / 2) / 50);
        return { el, text, score, href: el.href || el.closest("a")?.href || "" };
      })
      .sort((a, b) => b.score - a.score);
    const chosen = candidates[0];
    if (!chosen) {
      window.scrollTo(0, Math.round((document.documentElement.scrollHeight || document.body.scrollHeight || 0) * 0.65));
      return { clicked: false, reason: "live_room_link_not_found", sample: clean(document.body?.innerText || "").slice(0, 240) };
    }
    chosen.el.scrollIntoView({ block: "center", inline: "center" });
    if (chosen.href && chosen.href.includes("qianchuan.jinritemai.com")) {
      location.href = chosen.href;
    } else {
      chosen.el.click();
    }
    return { clicked: true, text: chosen.text, score: chosen.score, href: chosen.href || null };
  })()`;
}

function buildHourlyScrollExpression() {
  return `(() => {
    const touched = [];
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    window.scrollTo(0, Math.max(window.scrollY || 0, Math.round((document.documentElement.scrollHeight || document.body.scrollHeight || 0) * 0.62)));
    touched.push({ tag: "WINDOW", top: window.scrollY || 0 });
    const containers = Array.from(document.querySelectorAll("*"))
      .filter((el) => el && el.scrollHeight > el.clientHeight + 160 && el.clientHeight > 220)
      .sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))
      .slice(0, 10);
    containers.forEach((el) => {
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      if (!max) return;
      const text = clean(el.innerText || el.textContent || "");
      const isHourlyTable = /时间/.test(text) && /综合ROI|ROI/.test(text) && /整体消耗|综合成本|消耗/.test(text);
      el.scrollTop = isHourlyTable ? 0 : Math.max(el.scrollTop || 0, Math.round(max * 0.7));
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      touched.push({ tag: el.tagName, className: String(el.className || "").slice(0, 80), top: el.scrollTop, max, hourlyTable: isHourlyTable });
    });
    return { touched };
  })()`;
}

function buildSetHourlyTableScrollFractionExpression(fraction) {
  const safeFraction = Math.max(0, Math.min(1, Number(fraction) || 0));
  return `(() => {
    const fraction = ${safeFraction};
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const touched = [];
    const containers = Array.from(document.querySelectorAll("*"))
      .filter((el) => el && el.scrollHeight > el.clientHeight + 80 && el.clientHeight > 120)
      .sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))
      .slice(0, 16);
    containers.forEach((el) => {
      const text = clean(el.innerText || el.textContent || "");
      const isHourlyTable = /时间/.test(text) && /综合ROI|ROI/.test(text) && /整体消耗|综合成本|消耗/.test(text);
      if (!isHourlyTable) return;
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = Math.round(max * fraction);
      el.dispatchEvent(new Event("scroll", { bubbles: true }));
      touched.push({ tag: el.tagName, className: String(el.className || "").slice(0, 80), top: el.scrollTop, max, fraction });
    });
    return { touched };
  })()`;
}

function buildSortHourlyByTimeExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (el) => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const candidates = Array.from(document.querySelectorAll("th,[role='columnheader'],.arco-table-th,.semi-table-cell,.byted-table-cell,.byte-table-cell,span,div"))
      .map((el) => ({ el, text: clean(el.innerText || el.textContent || "") }))
      .filter((item) => item.text === "时间" && visible(item.el))
      .map((item) => {
        const header = item.el.closest("th,[role='columnheader'],.arco-table-th,.semi-table-cell,.byted-table-cell,.byte-table-cell") || item.el;
        const tableText = clean(header.closest("table,[role='table'],[role='grid'],.arco-table,.semi-table,.byted-table,.byte-table,.oc-table")?.innerText || header.parentElement?.innerText || "");
        let score = 0;
        if (/综合ROI|ROI/.test(tableText)) score += 50;
        if (/整体消耗|综合成本|消耗/.test(tableText)) score += 50;
        const rect = header.getBoundingClientRect();
        score += Math.max(0, 40 - Math.abs(rect.top - window.innerHeight / 2) / 10);
        return { el: header, score, text: item.text };
      })
      .sort((a, b) => b.score - a.score);
    const chosen = candidates[0];
    if (!chosen) return { clicked: false, reason: "time_header_not_found" };
    chosen.el.scrollIntoView({ block: "center", inline: "nearest" });
    chosen.el.click();
    return { clicked: true, score: chosen.score };
  })()`;
}

function buildEnsureHourlyDetailDataExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const clicked = [];
    const result = { url: location.href, clicked };
    if (location.href.includes("/uni-prom/detail")) {
      try {
        const url = new URL(location.href);
        const params = new URLSearchParams((url.hash || "").replace(/^#/, ""));
        const raw = params.get("uniDetail");
        if (raw) {
          const detail = JSON.parse(raw);
          let changed = false;
          if (detail.tb !== "data") { detail.tb = "data"; changed = true; }
          if (detail.edc !== "liveRace") { detail.edc = "liveRace"; changed = true; }
          if (detail.cst !== "0") { detail.cst = "0"; changed = true; }
          if (changed) {
            params.set("uniDetail", JSON.stringify(detail));
            history.replaceState(null, "", url.origin + url.pathname + url.search + "#" + params.toString());
            window.dispatchEvent(new HashChangeEvent("hashchange"));
            result.hashChanged = true;
          }
        }
      } catch (error) {
        result.hashError = error.message;
      }
    }
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const dataTab = Array.from(document.querySelectorAll("button,[role='tab'],[role='button'],a,span,div"))
      .map((el) => ({ el, text: clean(el.innerText || el.textContent || "") }))
      .filter((item) => item.text === "数据" && visible(item.el))
      .sort((a, b) => {
        const ar = a.el.getBoundingClientRect();
        const br = b.el.getBoundingClientRect();
        return (ar.top - br.top) || (ar.left - br.left);
      })[0];
    if (dataTab) {
      dataTab.el.click();
      clicked.push("数据");
    }
    const detailAnchor = Array.from(document.querySelectorAll("button,[role='button'],a,span,div,h2,h3"))
      .find((el) => /详细数据/.test(clean(el.innerText || el.textContent || "")) && visible(el));
    if (detailAnchor) {
      detailAnchor.scrollIntoView({ block: "center", inline: "nearest" });
      clicked.push("详细数据");
    } else {
      window.scrollTo(0, Math.round((document.documentElement.scrollHeight || document.body.scrollHeight || 0) * 0.72));
    }
    result.finalUrl = location.href;
    return result;
  })()`;
}

function buildSetHourlyBaseOnlyExpression(enabled, clickIfNeeded = true) {
  return `(() => {
    const want = ${enabled ? "true" : "false"};
    const clickIfNeeded = ${clickIfNeeded ? "true" : "false"};
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (el) => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const isChecked = (el) => {
      const box = el?.matches?.("input[type='checkbox']") ? el : (el?.querySelector?.("input[type='checkbox']") || el?.closest?.("label")?.querySelector?.("input[type='checkbox']"));
      if (box && typeof box.checked === "boolean") return box.checked;
      const candidate = box || el;
      const aria = candidate?.getAttribute?.("aria-checked");
      if (aria === "true") return true;
      if (aria === "false") return false;
      const pressed = candidate?.getAttribute?.("aria-pressed");
      if (pressed === "true") return true;
      if (pressed === "false") return false;
      const cls = String(candidate?.className || "");
      if (/checked|selected|active/.test(cls) && !/uncheck|unchecked/.test(cls)) return true;
      return null;
    };
    const switchSelector = "input[type='checkbox'],[role='checkbox'],[role='switch'],button[class*='switch'],span[class*='switch'],div[class*='switch'],.arco-switch,.semi-switch";
    const findSwitch = (el) => {
      const containers = [
        el,
        el.closest?.("label"),
        el.closest?.("button,[role='switch'],[role='checkbox']"),
        el.parentElement,
        el.parentElement?.parentElement,
        el.parentElement?.parentElement?.parentElement,
      ].filter(Boolean);
      for (const container of containers) {
        if (container.matches?.(switchSelector)) return container;
        const found = container.querySelector?.(switchSelector);
        if (found) return found;
      }
      return null;
    };
    const candidates = Array.from(document.querySelectorAll("label,span,div,input,button,[role='checkbox'],[role='switch']"))
      .map((el) => {
        const text = clean(el.innerText || el.textContent || el.getAttribute?.("aria-label") || "");
        if (!/只看基础数据/.test(text)) return null;
        const foundSwitch = findSwitch(el);
        const rect = el.getBoundingClientRect();
        let score = 0;
        if (text === "只看基础数据") score += 100;
        if (text.length <= 12) score += 60;
        if (el.matches?.("label,button,[role='switch'],[role='checkbox']")) score += 35;
        if (foundSwitch) score += 80;
        if (visible(el)) score += 20;
        if (text.length > 40) score -= 80;
        score -= Math.abs(rect.top - window.innerHeight / 2) / 80;
        return { el, text, foundSwitch, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    const label = candidates[0];
    if (!label) return { ok: false, wanted: want, reason: "base_only_toggle_not_found" };
    const container = label.el.closest("label") || label.el.parentElement || label.el;
    const checkbox = label.foundSwitch || container.querySelector?.(switchSelector) || label.el;
    const checked = isChecked(checkbox);
    if (checked === want) return { ok: true, wanted: want, checked, clicked: false };
    if (checked === null) return { ok: false, wanted: want, checked, clicked: false, reason: "base_only_state_unknown" };
    if (!clickIfNeeded) return { ok: false, wanted: want, checked, clicked: false, reason: "base_only_state_mismatch" };
    const target = checkbox || label.el;
    target.scrollIntoView({ block: "center", inline: "nearest" });
    target.click();
    return {
      ok: true,
      wanted: want,
      checked,
      clicked: true,
      labelText: label.text,
      targetTag: target.tagName || null,
      targetClass: String(target.className || "").slice(0, 80),
    };
  })()`;
}

function buildHourlyBreakdownExpression() {
  return `(() => {
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const num = (value) => {
      const raw = String(value || "").replaceAll(",", "");
      const match = raw.match(/-?\\d+(?:\\.\\d+)?/);
      if (!match) return null;
      const parsed = parseFloat(match[0]);
      if (!Number.isFinite(parsed)) return null;
      const unitText = raw.slice(match.index, match.index + match[0].length + 4);
      return /万/.test(unitText) ? Math.round(parsed * 10000 * 100) / 100 : parsed;
    };
    const money = (value) => Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
    const cellSelector = "th,td,[role='columnheader'],[role='cell'],.arco-table-th,.arco-table-td,.semi-table-cell,.byted-table-cell,.byte-table-cell,.oc-table-cell";
    const rowSelector = "tr,[role='row'],.arco-table-tr,.semi-table-row,.byted-table-row,.byte-table-row,.oc-table-row";
    const tableSelector = "table,[role='table'],[role='grid'],.arco-table,.semi-table,.byted-table,.byte-table,.oc-table";
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const cellsOf = (row) => Array.from(row.querySelectorAll(cellSelector))
      .filter((cell, index, cells) => !cells.some((other, otherIndex) => otherIndex !== index && other.contains(cell)))
      .map((cell) => clean(cell.innerText || cell.textContent || ""))
      .filter(Boolean);
    const normalizeHeader = (text) => {
      const value = clean(text);
      if (/^(时间|时段)$/.test(value) || /^(单小时|小时段)/.test(value)) return "time";
      if (/ROI|roi/.test(value)) return "roi";
      if (/投放类型/.test(value)) return "type";
      if (/消耗|花费|成本\\(元\\)|费用/.test(value) && !/订单|成交|转化/.test(value)) return "cost";
      if (/成交金额|成交GMV|支付金额|净成交金额|成交额/.test(value)) return "dealAmount";
      if (/成交订单|订单数|支付订单|转化数|成交数/.test(value)) return "orders";
      if (/订单成本|转化成本|成交成本/.test(value)) return "orderCost";
      if (/点击|观看|曝光/.test(value)) return "traffic";
      return "";
    };
    const timeLike = (text) => /(?:20\\d{2}-\\d{2}-\\d{2}\\s+\\d{1,2}:\\d{2})|(?:\\d{1,2}:\\d{2}\\s*[-~—至]\\s*\\d{1,2}:\\d{2})|(?:\\d{1,2}\\s*[点时]\\s*[-~—至]\\s*\\d{1,2}\\s*[点时])|(?:\\d{1,2}:00)/.test(text);
    const rowFromCells = (cells, keys) => {
      const item = {};
      keys.forEach((key, cellIndex) => {
        if (!key || cellIndex >= cells.length) return;
        if (key === "time") item.time = cells[cellIndex];
        else if (key === "type") item.type = cells[cellIndex];
        else if (!Number.isFinite(item[key])) item[key] = money(num(cells[cellIndex]));
      });
      if (!item.time || !timeLike(item.time)) item.time = cells.find(timeLike) || item.time || "";
      if (!Number.isFinite(item.cost) && cells.length >= 2) {
        const values = cells.map(num).filter((value) => Number.isFinite(value));
        item.cost = money(values.find((value) => value > 0));
        item.roi = money(values.find((value) => value >= 0 && value <= 100 && value !== item.cost));
      }
      if (item.time && (Number.isFinite(item.cost) || Number.isFinite(item.roi) || Number.isFinite(item.dealAmount))) {
        item.raw = clean(cells.join(" ")).slice(0, 220);
        return item;
      }
      return null;
    };
    const collectFlatCells = (root) => {
      const direct = Array.from(root.querySelectorAll(cellSelector))
        .filter((cell, index, cells) => visible(cell) && !cells.some((other, otherIndex) => otherIndex !== index && other.contains(cell)))
        .map((cell) => clean(cell.innerText || cell.textContent || ""))
        .filter(Boolean);
      if (direct.length >= 12) return direct;
      return Array.from(root.querySelectorAll("*"))
        .filter((el) => visible(el) && !Array.from(el.children || []).some((child) => clean(child.innerText || child.textContent || "")))
        .map((el) => clean(el.innerText || el.textContent || ""))
        .filter((text) => text && text.length <= 80);
    };
    const flatRowsFromTable = (root, headers) => {
      if (!root || !headers?.length) return [];
      const keys = headers.map(normalizeHeader);
      if (!keys.includes("time") || !keys.includes("roi") || !keys.includes("cost")) return [];
      const all = collectFlatCells(root);
      if (all.length < headers.length + 4) return [];
      let cursor = -1;
      const headerPositions = headers.map((headerText) => {
        const found = all.findIndex((text, index) => index > cursor && clean(text) === clean(headerText));
        if (found >= 0) cursor = found;
        return found;
      }).filter((index) => index >= 0);
      const start = headerPositions.length ? Math.max(...headerPositions) + 1 : all.findIndex(timeLike);
      let data = all.slice(Math.max(0, start)).filter((text) => !headers.some((headerText) => clean(headerText) === clean(text)));
      const firstTime = data.findIndex(timeLike);
      if (firstTime > 0) data = data.slice(firstTime);
      if (data.length < 4 || !timeLike(data[0])) return [];
      const parsed = [];
      if (timeLike(data[1] || "")) {
        let rowCount = 0;
        while (rowCount < data.length && timeLike(data[rowCount])) rowCount += 1;
        if (rowCount < 1) return [];
        for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
          const cells = keys.map((_, colIndex) => data[colIndex * rowCount + rowIndex] || "");
          const item = rowFromCells(cells, keys);
          if (item) parsed.push(item);
        }
      } else {
        const columnCount = keys.length;
        for (let offset = 0; offset + columnCount <= data.length; offset += columnCount) {
          const item = rowFromCells(data.slice(offset, offset + columnCount), keys);
          if (item) parsed.push(item);
        }
      }
      return parsed;
    };
    const rows = Array.from(document.querySelectorAll(rowSelector));
    const headerCandidates = rows.map((row, index) => ({ index, cells: cellsOf(row) }))
      .filter((item) => item.cells.length >= 3)
      .map((item) => ({ ...item, keys: item.cells.map(normalizeHeader) }))
      .filter((item) => item.keys.includes("time") && item.keys.includes("roi") && item.keys.includes("cost"));
    const header = headerCandidates[0] || null;
    const hourlyRows = [];
    if (header) {
      for (let index = header.index + 1; index < rows.length; index += 1) {
        const cells = cellsOf(rows[index]);
        if (cells.length < 3) continue;
        const allText = clean(cells.join(" "));
        if (!timeLike(allText)) continue;
        const item = rowFromCells(cells, header.keys);
        if (item) hourlyRows.push(item);
      }
      if (!hourlyRows.length) {
        const root = rows[header.index]?.closest(tableSelector) || rows[header.index]?.parentElement || document.body;
        hourlyRows.push(...flatRowsFromTable(root, header.cells));
      }
    }
    if (!hourlyRows.length) {
      const text = clean(document.body?.innerText || "");
      const matches = text.match(/\\d{1,2}:\\d{2}\\s*[-~—至]\\s*\\d{1,2}:\\d{2}[^\\n]{0,160}/g) || [];
      matches.slice(0, 36).forEach((line) => {
        const values = line.match(/-?\\d[\\d,]*(?:\\.\\d+)?%?/g) || [];
        const time = line.match(/\\d{1,2}:\\d{2}\\s*[-~—至]\\s*\\d{1,2}:\\d{2}/)?.[0] || "";
        const nums = values.map(num).filter((value) => Number.isFinite(value));
        if (time && nums.length >= 2) hourlyRows.push({ time, cost: money(nums[2] ?? nums[0]), roi: money(nums.find((value) => value >= 0 && value <= 100)), raw: line });
      });
    }
    const unique = [];
    const seen = new Set();
    hourlyRows.forEach((row) => {
      const key = clean(row.time || row.raw || "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      unique.push(row);
    });
    return {
      title: document.title,
      url: location.href,
      text: document.body?.innerText || "",
      hourlyRows: unique.slice(0, 36),
      headers: header?.cells || [],
    };
  })()`;
}

module.exports = {
  buildOpenHourlyDetailExpression,
  buildHourlyScrollExpression,
  buildSetHourlyTableScrollFractionExpression,
  buildSortHourlyByTimeExpression,
  buildEnsureHourlyDetailDataExpression,
  buildSetHourlyBaseOnlyExpression,
  buildHourlyBreakdownExpression,
};
