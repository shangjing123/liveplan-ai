function buildDateProbeExpression(today) {
  return `(() => {
    const today = ${JSON.stringify(today)};
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (node) => {
      if (!node) return false;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
    };
    const normalizeDate = (value) => {
      const match = String(value || "").match(/(20\\d{2})[\\/.-](\\d{1,2})[\\/.-](\\d{1,2})/);
      if (!match) return "";
      return match[1] + "-" + match[2].padStart(2, "0") + "-" + match[3].padStart(2, "0");
    };
    const dateList = (value) => Array.from(String(value || "").matchAll(/(20\\d{2})[\\/.-](\\d{1,2})[\\/.-](\\d{1,2})/g))
      .map((match) => match[1] + "-" + match[2].padStart(2, "0") + "-" + match[3].padStart(2, "0"));
    const url = new URL(location.href);
    const urlDates = String(url.searchParams.get("dr") || "").split(",").map(normalizeDate).filter(Boolean);
    const candidates = Array.from(document.querySelectorAll("input,button,[role='button'],[role='combobox'],.arco-picker,.semi-datepicker,[class*='date'],[class*='Date']"))
      .filter(visible)
      .map((node) => {
        const parent = node.closest(".arco-picker,.semi-datepicker,[class*='range'],[class*='Range']");
        const value = clean([node.value, node.innerText, node.textContent, node.getAttribute("aria-label"), node.getAttribute("title"), parent?.innerText, parent?.textContent].filter(Boolean).join(" "));
        const dates = dateList(value);
        const date = dates[0] || "";
        const rect = node.getBoundingClientRect();
        const cls = String(node.className || "");
        let score = 0;
        if (dates.length >= 2) score += 180;
        else if (date) score += 140;
        if (/picker|date|range|calendar/i.test(cls + " " + node.getAttribute("role"))) score += 60;
        if (node.tagName === "INPUT") score += 35;
        if (rect.top < Math.max(420, window.innerHeight * 0.45)) score += 25;
        if (rect.top > window.innerHeight * 0.8) score -= 80;
        return { node, value, date, dates, score };
      })
      .filter((item) => item.date || item.score >= 60)
      .sort((a, b) => b.score - a.score);
    const current = candidates.find((item) => item.dates?.length >= 2) || candidates.find((item) => item.date) || candidates[0];
    const currentDates = current?.dates?.length ? current.dates : urlDates;
    const rangeStart = currentDates[0] || "";
    const rangeEnd = currentDates[1] || currentDates[0] || "";
    const rangeConfirmed = Boolean(rangeStart && rangeEnd && rangeStart === today && rangeEnd === today);
    const loading = Array.from(document.querySelectorAll("[aria-busy='true'],[class*='loading'],[class*='Loading'],[class*='spin'],[class*='Spin']"))
      .some((node) => {
        if (!visible(node)) return false;
        if (node.getAttribute("aria-busy") === "true") return true;
        const text = clean(node.innerText || node.textContent || "");
        return /loading|spin|加载/i.test(String(node.className || "")) && /^(loading|loading\\.{1,3}|加载中|加载中\\.{1,3}|加载\\.{1,3})$/i.test(text);
      });
    return {
      ok: Boolean(current || urlDates.length), today, currentDate: rangeStart, currentText: current?.value || "", currentDates,
      rangeStart, rangeEnd, rangeConfirmed, urlRange: urlDates, urlRangeConfirmed: urlDates.length === 2 && urlDates[0] === today && urlDates[1] === today,
      needsSwitch: Boolean((rangeStart || rangeEnd) && !rangeConfirmed), loading, url: location.href,
    };
  })()`;
}

function buildOpenDatePickerExpression(today) {
  return `(() => {
    const today = ${JSON.stringify(today)};
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (node) => { const rect = node?.getBoundingClientRect?.(); const style = node ? getComputedStyle(node) : null; return Boolean(rect && style && rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden"); };
    const normalizeDate = (value) => { const match = String(value || "").match(/(20\\d{2})[\\/.-](\\d{1,2})[\\/.-](\\d{1,2})/); return match ? match[1] + "-" + match[2].padStart(2, "0") + "-" + match[3].padStart(2, "0") : ""; };
    const target = Array.from(document.querySelectorAll("input,button,[role='button'],[role='combobox'],.arco-picker,.semi-datepicker,[class*='date'],[class*='Date']"))
      .filter(visible).map((node) => { const text = clean(node.value || node.innerText || node.textContent || node.getAttribute("aria-label") || ""); const date = normalizeDate(text); const rect = node.getBoundingClientRect(); const cls = String(node.className || ""); let score = date ? 160 : 0; if (/picker|date|range|calendar/i.test(cls + " " + node.getAttribute("role"))) score += 60; if (node.tagName === "INPUT") score += 35; if (rect.top < Math.max(420, window.innerHeight * 0.45)) score += 25; return { node, date, text, score }; }).sort((a, b) => b.score - a.score)[0];
    if (!target) return { ok: false, error: "date_picker_not_found", today };
    const clickable = target.node.closest("button,[role='button'],[role='combobox'],.arco-picker,.semi-datepicker,label") || target.node;
    clickable.scrollIntoView({ block: "center", inline: "center" }); clickable.click();
    return { ok: true, currentDate: target.date, currentText: target.text, today };
  })()`;
}

function buildSelectTodayExpression(today) {
  return `(() => {
    const today = ${JSON.stringify(today)};
    const day = String(Number(today.slice(-2)));
    const clean = (value) => String(value || "").replace(/\\s+/g, " ").trim();
    const visible = (node) => { const rect = node?.getBoundingClientRect?.(); const style = node ? getComputedStyle(node) : null; return Boolean(rect && style && rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden"); };
    const nodes = Array.from(document.querySelectorAll("[data-value],[data-date],[title],[aria-label],button,td,[role='gridcell'],[role='button']")).filter(visible);
    const exact = nodes.map((node) => ({ node, marker: [node.getAttribute("data-value"), node.getAttribute("data-date"), node.getAttribute("title"), node.getAttribute("aria-label"), clean(node.innerText || node.textContent || "")].join(" ") }))
      .find((item) => item.marker.includes(today));
    const todayButton = nodes.find((node) => /^(今天|今日)$/.test(clean(node.innerText || node.textContent || node.getAttribute("aria-label") || "")));
    const dayCell = nodes.find((node) => clean(node.innerText || node.textContent || "") === day && !/disabled|outside|prev|next/.test(String(node.className || "")));
    const target = exact?.node || todayButton || dayCell;
    if (!target) return { ok: false, error: "today_cell_not_found", today };
    const clickable = target.closest("button,td,[role='gridcell'],[role='button']") || target;
    clickable.scrollIntoView({ block: "center", inline: "center" }); clickable.click();
    return { ok: true, today, selected: clean(clickable.innerText || clickable.textContent || clickable.getAttribute("aria-label") || "") };
  })()`;
}

module.exports = {
  buildDateProbeExpression,
  buildOpenDatePickerExpression,
  buildSelectTodayExpression,
};
