const fs = require("node:fs");
const path = require("node:path");

// Diagnostics deliberately fail loudly for a missing or corrupt state file.
function loadState() {
  return JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/state.json"), "utf8"));
}

module.exports = { loadState };
