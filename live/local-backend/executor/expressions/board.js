function buildBoardExpression() {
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
    const firstNextIndex = (text, from, labels = []) => {
      const indexes = labels
        .map((item) => text.indexOf(item, from))
        .filter((index) => index >= 0);
      return indexes.length ? Math.min(...indexes) : -1;
    };
    const readNumberField = (text, label, nextLabels = []) => {
      const index = text.indexOf(label);
      if (index < 0) return null;
      const start = index + label.length;
      const end = firstNextIndex(text, start, nextLabels);
      const segment = text.slice(start, end >= 0 ? end : start + 90).trim();
      if (!segment || /^[-—–]/.test(segment)) return null;
      const match = segment.match(/-?\\d[\\d,]*(?:\\.\\d+)?/);
      return match ? num(match[0]) : null;
    };
    const text = clean(document.body?.innerText || "");
    const orderCount = readNumberField(text, "整体成交订单数", ["GPM", "千次观看成交金额", "观看成交转化率", "观看成交率", "观看-成交率"])
      ?? readNumberField(text, "成交订单数", ["GPM", "千次观看成交金额", "观看成交转化率", "观看成交率", "观看-成交率", "直播实时评论"]);
    const orderCost = readNumberField(text, "整体成交订单成本(元)", ["实时在线人数", "在线人数", "曝光观看率", "曝光-观看率"])
      ?? readNumberField(text, "整体成交订单成本", ["实时在线人数", "在线人数", "曝光观看率", "曝光-观看率"])
      ?? readNumberField(text, "成交订单成本", ["实时在线人数", "在线人数", "曝光观看率", "曝光-观看率"])
      ?? readNumberField(text, "订单成本", ["实时在线人数", "在线人数", "曝光观看率", "曝光-观看率"]);
    const gpm = readNumberField(text, "千次观看成交金额", ["观看成交转化率", "观看成交率", "观看-成交率", "整体成交订单成本"])
      ?? readNumberField(text, "GPM(元)", ["观看成交转化率", "观看成交率", "观看-成交率", "整体成交订单成本"])
      ?? readNumberField(text, "GPM", ["观看成交转化率", "观看成交率", "观看-成交率", "整体成交订单成本"]);
    const watchConversionRate = readNumberField(text, "观看-成交率", ["整体成交订单成本", "成交订单成本", "订单成本"])
      ?? readNumberField(text, "观看成交率", ["整体成交订单成本", "成交订单成本", "订单成本"])
      ?? readNumberField(text, "观看成交转化率", ["整体成交订单成本", "成交订单成本", "订单成本"]);
    const totalViewers = readNumberField(text, "直播间整体观看人数", ["整体趋势", "素材表现", "成交渠道构成"])
      ?? readNumberField(text, "整体观看人数", ["整体趋势", "素材表现", "成交渠道构成"])
      ?? readNumberField(text, "观看人数", ["整体趋势", "素材表现", "成交渠道构成"]);
    const onlineCount = readNumberField(text, "实时在线人数", ["曝光观看率", "曝光-观看率", "直播间整体观看人数", "整体观看人数", "观看人数"])
      ?? readNumberField(text, "在线人数", ["曝光观看率", "曝光-观看率", "直播间整体观看人数", "整体观看人数", "观看人数"]);
    const exposureWatchRate = readNumberField(text, "曝光-观看率", ["直播间整体观看人数", "整体观看人数", "观看人数", "整体趋势"])
      ?? readNumberField(text, "曝光观看率(次数)", ["直播间整体观看人数", "整体观看人数", "观看人数", "整体趋势"])
      ?? readNumberField(text, "曝光观看率", ["直播间整体观看人数", "整体观看人数", "观看人数", "整体趋势"]);
    const metrics = {
      orderCount: Number.isFinite(orderCount) ? Math.round(orderCount) : null,
      orderCost: money(orderCost),
      gpm: money(gpm),
      watchConversionRate: money(watchConversionRate),
      totalViewers: Number.isFinite(totalViewers) ? Math.round(totalViewers) : null,
      onlineCount: Number.isFinite(onlineCount) ? Math.round(onlineCount) : null,
      exposureWatchRate: money(exposureWatchRate),
    };
    const coreLoaded = Number.isFinite(orderCount) && Number.isFinite(orderCost) && Number.isFinite(watchConversionRate);
    const domReady = text.includes("GPM") || text.includes("千次观看成交金额") || text.includes("在线人数") || text.includes("曝光观看率") || text.includes("观看-成交率");
    return {
      ok: coreLoaded && domReady,
      metrics: Object.fromEntries(Object.entries(metrics).filter(([, value]) => Number.isFinite(value))),
      title: document.title,
      url: location.href,
      textSample: text.slice(0, 500),
      hints: ["成交订单数", "成交订单成本", "GPM", "千次观看成交金额", "观看成交率", "观看-成交率", "观看人数", "在线人数", "曝光观看率", "曝光-观看率"].filter((item) => text.includes(item)),
    };
  })()`;
}

module.exports = {
  buildBoardExpression,
};
