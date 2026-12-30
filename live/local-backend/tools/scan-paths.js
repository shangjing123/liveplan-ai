const { interceptedSnapshots } = require("./snapshots");

const TARGETS = ["gpm", "online", "watch_user", "total_watch", "exposure", "show_to_watch", "view_conversion", "audience", "viewer"];

function scanTargets(value) {
  const text = JSON.stringify(value || {}).toLowerCase();
  return TARGETS.filter((target) => text.includes(target));
}

const groups = new Map();
for (const { route, data } of interceptedSnapshots()) {
  const current = groups.get(route) || { count: 0, targets: new Set() };
  current.count += 1;
  scanTargets(data).forEach((target) => current.targets.add(target));
  groups.set(route, current);
}

const rows = [...groups.entries()].map(([route, data]) => ({
  route,
  count: data.count,
  targets: [...data.targets].sort(),
})).sort((a, b) => b.targets.length - a.targets.length || b.count - a.count || a.route.localeCompare(b.route));

console.log("path | 命中次数 | 含目标字段");
rows.forEach((row) => {
  console.log(`${row.route} | ${row.count} | ${row.targets.join(", ") || "--"}`);
});
