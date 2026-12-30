const path = require("node:path");
const { readJsonl } = require("../lib/local-files");

const SNAPSHOT_FILE = path.resolve(__dirname, "../data/snapshots.jsonl");

function describeUrl(value) {
  try {
    const url = new URL(value);
    return { host: url.host, route: url.pathname };
  } catch {
    const route = String(value || "unknown").split("?")[0] || "unknown";
    return { host: "unknown", route };
  }
}

function* interceptedSnapshots() {
  for (const item of readJsonl(SNAPSHOT_FILE, Infinity)) {
    if (item.pageType !== "apiIntercept") continue;
    const location = describeUrl(item.fields?.url || item.url || "");
    yield { ...location, data: item.fields?.data ?? item.fields };
  }
}

module.exports = { interceptedSnapshots };
