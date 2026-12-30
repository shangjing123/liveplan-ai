const { test } = require("node:test");
const assert = require("node:assert/strict");

async function session() {
  const { createSimulation } = await import("../public/demo/simulation.js");
  let now = 0;
  const sim = createSimulation({ elapsed: () => now, delay: async () => {} });
  async function api(path, payload, status = 200) {
    const response = await sim.request("/api/" + path, { body: JSON.stringify(payload) });
    assert.equal(response.status, status, path);
    return response.json();
  }
  return { ...sim, api, dashboard: () => api("dashboard.php"), advance(ms) { now += ms; } };
}

test("simulation starts with the recorded scenario and independent clocks and preferences", async () => {
  const a = await session(), b = await session();
  const start = await a.dashboard();
  assert.equal(start.metrics.overallRoi.toFixed(2), "6.93");
  assert.equal((start.fiveMinRevenue / start.fiveMinSpend).toFixed(2), "4.04");
  assert.equal(start.metrics.tasks.length, 4);
  for (const [minutes, length] of [[1, 30], [5, 27], [30, 5]]) {
    a.storage.setItem("trendGranularity", minutes);
    const state = await a.dashboard();
    assert.equal(state.boardTrend.granularity, minutes);
    assert.equal(state.boardTrend.points.slice(-30).length, length);
    assert.equal(state.fiveMinSpend, start.fiveMinSpend);
    assert.equal(state.fiveMinRevenue, start.fiveMinRevenue);
  }
  a.advance(3000);
  assert.ok((await a.dashboard()).metrics.overallCost > start.metrics.overallCost);
  assert.deepEqual(await b.dashboard(), start);
  await a.api("config", { investmentSop: { ...start.config.investmentSop, targetRoi: 4 } });
  assert.equal((await a.api("ai/trigger", {})).ai.decision, "observe");
  assert.equal((await b.dashboard()).config.targetRoi, 6.5);
});

test("simulated actions support rejection, dry runs and a frozen end-of-stream report", async () => {
  const s = await session();
  const { ai } = await s.api("ai/trigger", {});
  const [best, low] = (await s.dashboard()).metrics.tasks;
  assert.equal(ai.actions[0].payload.taskId, low.taskId);
  assert.equal(ai.actions[0].type, "pause_task");
  await s.api("action/reject", { id: ai.actions[0].id, reason: "继续观察" });
  const { action } = await s.api("action/command", {
    taskId: best.taskId, actionType: "increase_task_budget", budgetIncrease: 200,
  });
  assert.equal(action.payload.budget, 1200);
  await s.api("action/batch-approve", { ids: [action.id] });
  const state = await s.dashboard();
  assert.equal(state.actions[0].execution.dryRun, true);
  assert.equal(state.actions[1].status, "rejected");
  assert.equal(state.metrics.tasks[0].budget, 1000);
  s.end();
  const final = await s.dashboard();
  assert.equal(final.liveLifecycle.status, "off_air");
  assert.equal(final.dailyReview.metrics.totalCost, state.metrics.overallCost);
  s.advance(60000);
  assert.deepEqual(await s.dashboard(), final);
  await s.api("action/command", {}, 403);
});

test("the simulation has no real execution, secrets, notifications or network fallback", async () => {
  const s = await session();
  await s.api("config", { executorDryRun: false }, 403);
  await s.api("config", { actionMode: "armed" }, 403);
  await s.api("action/execute", { forceReal: true }, 403);
  for (const route of ["secret", "dingtalk/test", "dashboard/session", "tabs/init", "unknown"]) {
    await s.api(route, {}, 403);
  }
  assert.equal((await s.dashboard()).config.executorDryRun, true);
});

test("the walkthrough streams bounded byte ranges and supports seeking to the end", async (t) => {
  const http = require("node:http");
  const { sendDemoVideo } = require("../lib/demo-video");
  const fs = require("node:fs");
  const file = require.resolve("../public/demo/walkthrough.mp4");
  const size = fs.statSync(file).size;
  const server = http.createServer((req, res) => sendDemoVideo(req, res, file));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/`;
  const head = await fetch(url, { method: "HEAD" });
  assert.equal(head.headers.get("content-type"), "video/mp4");
  assert.equal(head.headers.get("content-length"), String(size));
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  const read = range => fetch(url, { headers: { Range: "bytes=" + range } });
  const header = await read("4-7");
  assert.equal(header.status, 206);
  assert.equal(await header.text(), "ftyp");
  const last = await read("-16");
  assert.equal(last.headers.get("content-range"), `bytes ${size - 16}-${size - 1}/${size}`);
  assert.equal((await last.arrayBuffer()).byteLength, 16);
  assert.equal((await read(size + "-")).status, 416);
});
