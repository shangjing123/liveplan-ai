const ICON_NAME_LABELS = {
  "oc-icon-light-edit": "编辑",
  "oc-icon-ellipsis": "更多",
  "oc-icon-logout": "退出",
  "oc-icon-video-play": "播放",
  "oc-icon-delete": "删除",
  "oc-chart-histogram": "趋势图",
  iconPause: "暂停",
  iconEdit: "编辑",
  iconDelete: "删除",
};

function clickLabel(value) {
  return ICON_NAME_LABELS[value] || value || "";
}

function actionKind(type = "") {
  if (type.includes("pause")) return "pause";
  if (type === "end_task" || type.includes("stop_task")) return "end";
  if (type.includes("duration") || type.includes("extend") || type.includes("time")) return "duration";
  if (type.includes("increase") || type.includes("budget")) return "budget";
  if (type.includes("decrease")) return "budget";
  if (type.includes("roi")) return "roi";
  return "unknown";
}

function isCreateAction(type = "") {
  return ["create_boost_task", "create_oneclick_task"].includes(String(type || ""));
}

function normalizeMaterialIds(value, fallback = "") {
  const raw = Array.isArray(value) ? value : String(value || "").split(/[,，\s]+/);
  const ids = raw.map((item) => String(item || "").trim()).filter((item) => /^\d{8,}$/.test(item));
  if (!ids.length && /^\d{8,}$/.test(String(fallback || "").trim())) ids.push(String(fallback).trim());
  return Array.from(new Set(ids)).slice(0, 10);
}

function taskIdFromNeedle(value = "") {
  const text = String(value || "");
  const match = text.match(/ID[：:]?\s*(\d{8,})/) || text.match(/\b(\d{12,})\b/);
  return match?.[1] || "";
}

function taskTabKind(action = {}) {
  const taskType = String(action.payload?.taskType || action.payload?.boostType || "").trim();
  if (/oneClick|oneclick|一键|起量/i.test(taskType) || action.type === "create_oneclick_task") return "oneclick";
  return "material";
}

module.exports = {
  ICON_NAME_LABELS,
  clickLabel,
  actionKind,
  isCreateAction,
  normalizeMaterialIds,
  taskIdFromNeedle,
  taskTabKind,
};
