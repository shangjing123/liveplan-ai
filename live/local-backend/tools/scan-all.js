const { interceptedSnapshots } = require("./snapshots");

const domains = new Map();
for (const { host, route } of interceptedSnapshots()) {
  if (!domains.has(host)) domains.set(host, new Map());
  const paths = domains.get(host);
  paths.set(route, (paths.get(route) || 0) + 1);
}

[...domains.entries()].sort((a, b) => {
  const aCount = [...a[1].values()].reduce((sum, count) => sum + count, 0);
  const bCount = [...b[1].values()].reduce((sum, count) => sum + count, 0);
  return bCount - aCount || a[0].localeCompare(b[0]);
}).forEach(([host, paths]) => {
  const total = [...paths.values()].reduce((sum, count) => sum + count, 0);
  console.log(`\n${host} | 总命中 ${total}`);
  [...paths.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([route, count]) => {
    console.log(`  ${route} | ${count}`);
  });
});
