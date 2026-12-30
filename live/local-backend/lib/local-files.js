const fs = require("node:fs");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback = {}) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function appendJsonl(file, value) {
  fs.appendFileSync(file, `${JSON.stringify(value)}\n`);
}

function readJsonl(file, limit = 500) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean);
  return lines.slice(-limit).flatMap((line) => {
    try {
      const value = JSON.parse(line);
      return value ? [value] : [];
    } catch {
      // A partial write must not hide earlier valid samples.
      return [];
    }
  });
}

module.exports = {
  ensureDir,
  readJson,
  writeJson,
  appendJsonl,
  readJsonl,
};
