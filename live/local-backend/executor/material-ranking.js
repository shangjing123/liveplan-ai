const { materialIdOf } = require("../lib/metrics");

const SORT_FIELDS = new Map([
  ["topSpend", "spend"],
  ["comprehensiveRoi", "materialRoi"],
  ["highCtr", "ctr"],
  ["highCvr", "cvr"],
]);
const MAX_CANDIDATES = 10;

function supportsScreen(type) {
  return type === "manual" || type === "potentialMaterial" || SORT_FIELDS.has(type);
}

function numberOf(value) {
  const parsed = Number(String(value ?? "").replaceAll(",", "").replaceAll("%", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function sortBy(items, field) {
  return [...items].sort((left, right) => (numberOf(right[field]) || -Infinity) - (numberOf(left[field]) || -Infinity));
}

function potentialMaterials(items = []) {
  const candidates = items.filter((item) => {
    const ctr = numberOf(item.ctr);
    const spend = numberOf(item.spend);
    const clickCount = numberOf(item.clickCount ?? item["点击次数"]);
    const boostStatus = String(item.boostStatus ?? item["追投状态"] ?? "");
    const auditStatus = String(item.auditStatus ?? item["审核状态"] ?? "");
    const materialRoi = numberOf(item.materialRoi ?? item["素材ROI"]);
    return Number.isFinite(ctr) && ctr > 0
      && Number.isFinite(clickCount) && clickCount > 0
      && Number.isFinite(spend) && spend >= 0
      && item.boostStatusKnown === true && boostStatus === "未追投"
      && !/未通过|拒绝|失败/.test(auditStatus)
      && Number.isFinite(materialRoi) && materialRoi >= 2;
  });
  const spends = candidates.map((item) => numberOf(item.spend)).sort((a, b) => a - b);
  if (!spends.length) return [];
  const medianSpend = spends[Math.floor((spends.length - 1) / 2)];
  const highestSpend = spends.at(-1);
  return candidates
    .filter((item) => numberOf(item.spend) <= medianSpend && numberOf(item.spend) < highestSpend)
    .sort((left, right) => numberOf(right.clickCount ?? right["点击次数"]) - numberOf(left.clickCount ?? left["点击次数"])
      || numberOf(right.ctr) - numberOf(left.ctr)
      || numberOf(left.spend) - numberOf(right.spend));
}

function selectMaterials(type, items, manualIds = []) {
  if (type === "manual") {
    const ids = Array.isArray(manualIds) ? manualIds : [];
    const wanted = new Set(ids.map((id) => String(id).trim()).filter(Boolean));
    return items.filter((item) => wanted.has(materialIdOf(item))).slice(0, Math.min(wanted.size, MAX_CANDIDATES));
  }
  const ranked = type === "potentialMaterial"
    ? potentialMaterials(items)
    : sortBy(items, SORT_FIELDS.get(type));
  return ranked.slice(0, MAX_CANDIDATES);
}

module.exports = {
  supportsScreen,
  selectMaterials,
};
