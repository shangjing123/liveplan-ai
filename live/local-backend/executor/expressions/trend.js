function buildDomReadyExpression() {
  return `(() => {
    const text = String(document.body?.innerText || "").replace(/\\s+/g, " ").trim();
    return {
      ok: text.includes("整体趋势") && text.includes("综合成本") && text.includes("净成交金额"),
      title: document.title,
      url: location.href,
      textSample: text.slice(0, 500),
    };
  })()`;
}

module.exports = {
  buildDomReadyExpression,
};
