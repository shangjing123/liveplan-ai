// Keep both distributions self-contained. The extension cannot load files above its own root.
const fs = require("node:fs");
const path = require("node:path");
const source = path.resolve(__dirname, "../chrome-extension/dashboard");
const standalone = path.resolve(__dirname, "../qianchuan-live-dashboard");
for (const file of ["app.js", "schema.js"]) {
  fs.copyFileSync(path.join(source, file), path.join(standalone, file));
}
