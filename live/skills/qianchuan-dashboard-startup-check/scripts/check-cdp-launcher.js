#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const launcher = process.argv[2] || path.join(process.env.HOME || "", "Desktop", "千川调控台.command");
const source = fs.readFileSync(launcher, "utf8");

const checks = [
  [/open\s+-a\s+["']Google Chrome["']\s+--args/, false, "launcher_reuses_existing_chrome_without_cdp"],
  [/--remote-debugging-port=9222/, true, "launcher_missing_remote_debugging_port"],
  [/--user-data-dir=\/tmp\/qianchuan-cdp/, true, "launcher_missing_dedicated_profile"],
  [/open\s+-n[a-z]*\s+["']Google Chrome["']/, true, "launcher_does_not_start_dedicated_chrome"],
];
for (const [pattern, required, error] of checks) {
  if (pattern.test(source) !== required) throw new Error(error);
}

console.log(JSON.stringify({ ok: true, launcher }));
