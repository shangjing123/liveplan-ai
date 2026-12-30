// DOM values may include a unit after the number. Budget validation uses stricter parsing.
function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function num(value) {
  const parsed = Number.parseFloat(String(value ?? "").replaceAll(",", "").replaceAll("%", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function money(value) {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

function materialIdOf(item = {}) {
  return String(item.materialId || item["素材ID"] || "").trim();
}

module.exports = {
  cleanText,
  num,
  money,
  materialIdOf,
};
