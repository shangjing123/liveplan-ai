const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("standalone inspection mirrors the extension's shared form and record logic", () => {
  for (const file of ["app.js", "schema.js"]) {
    assert.ok(read("qianchuan-live-dashboard/" + file) === read("chrome-extension/dashboard/" + file), file + " diverged");
  }
});

test("both entry points keep a standalone schema and independent history records", () => {
  for (const dir of ["chrome-extension/dashboard", "qianchuan-live-dashboard"]) {
    const window = {};
    vm.runInNewContext(read(dir + "/schema.js"), { window });
    const input = { data:{overallCost:100, hourRoi:Infinity}, quadrant:{key:"Q",label:"Test"} };
    const first = window.createInspectionRecord(input);
    const second = window.createInspectionRecord(input);
    first.userAction.action = "test";
    assert.equal(second.userAction.action, "");
    assert.equal(second.metrics.hourRoi, null);
    assert.equal(second.metrics.overallCost, 100);
    assert.equal(window.INSPECTION_RECORDS_KEY, "inspection_records");
  }
});

test("extension resources are packaged and isolated to existing host permissions", () => {
  const manifest = JSON.parse(read("chrome-extension/manifest.json"));
  assert.deepEqual(manifest.permissions, ["activeTab","storage","alarms","notifications"]);
  assert.deepEqual(manifest.host_permissions, ["http://127.0.0.1:8788/*"]);
  for (const size of [16,48]) {
    const relative = manifest.icons?.[size];
    assert.ok(relative, "missing packaged icon " + size);
    const image = fs.readFileSync(path.join(root,"chrome-extension",relative));
    assert.equal(image.readUInt32BE(16), size);
    assert.equal(image.readUInt32BE(20), size);
  }
  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, ["*://qianchuan.jinritemai.com/*"]);
    for (const file of script.js) assert.ok(read("chrome-extension/" + file).length);
  }
});
