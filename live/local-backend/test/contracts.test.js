const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { findAdContextFromState, findLiveContextFromState } = require("../lib/qianchuan-url");
const { shouldCallAI } = require("../lib/trigger");
const { detectManualOperations } = require("../lib/operation-learner");

function component(relativePath) {
  assert.ok(fs.existsSync(path.join(__dirname, relativePath + ".js")), "Missing shared module " + relativePath);
  return require(relativePath);
}

test("collector parsing keeps numeric prefixes, punctuation, and missing values distinct", () => {
  const { num, cleanText, money, materialIdOf } = component("../lib/metrics");
  assert.equal(num("1,503.4% 元"), 1503.4);
  assert.equal(num("—"), null);
  assert.equal(num(null), null);
  assert.equal(cleanText("  任务\n\t列表  "), "任务 列表");
  assert.equal(money(34.567), 34.57);
  assert.equal(money("4"), null);
  assert.equal(materialIdOf({ 素材ID: " 0123 " }), "0123");
});

test("CDP callers retain separate sync and awaitPromise modes", async () => {
  const { evaluate, evaluateAsync } = component("../executor/collector-runtime");
  const calls = [];
  const client = { async send(method, args) {
    calls.push([method, args]);
    return { result: { value: args.awaitPromise ? 2 : 1 } };
  } };
  assert.equal(await evaluate(client, "a"), 1);
  assert.equal(await evaluateAsync(client, "b"), 2);
  assert.deepEqual(calls, [
    ["Runtime.evaluate", { expression: "a", returnByValue: true }],
    ["Runtime.evaluate", { expression: "b", returnByValue: true, awaitPromise: true }],
  ]);
});

test("trend and board use the same target and preserve anchors", () => {
  const { extractLiveContext, buildBoardUrl } = component("../executor/board-tab");
  const context = extractLiveContext([{url:"https://example.test/?live_room_id=9"},
    {url:"https://qianchuan.jinritemai.com/board-next?live_room_id=50000000&anchorId=600000"}]);
  assert.deepEqual(context, {liveRoomId:"50000000", anchorId:"600000"});
  assert.equal(buildBoardUrl(context, "10000000"), "https://qianchuan.jinritemai.com/board-next?live_room_id=50000000&aavid=10000000&fromModule=uni_promotion_v2&anchorId=600000");
  assert.equal(buildBoardUrl({}), "");
});

test("material ranking does not mutate input and respects manual cap", () => {
  const { selectMaterials } = component("../executor/material-ranking");
  const rows = Array.from({length:12}, (_, i) => ({ materialId:String(i), spend:i, ctr:12-i, cvr:i, materialRoi:i+2, clickCount:1, boostStatusKnown:true, boostStatus:"未追投" }));
  for (const key of ["comprehensiveRoi", "highCvr", "topSpend"]) {
    const result = selectMaterials(key, rows);
    assert.equal(result.length, 10);
    assert.equal(result[0], rows[11]);
  }
  assert.equal(selectMaterials("highCtr", rows)[0], rows[0]);
  assert.deepEqual(selectMaterials("manual", rows, [" 2 ", 2, "3"]), rows.slice(2,4));
  assert.deepEqual(selectMaterials("potentialMaterial", rows), rows.slice(0,6));
  assert.equal(rows[0].materialId, "0");
});

test("task and room recovery skip secrets and cycles, respect account and inherited time", () => {
  const host = "https://qianchuan.jinritemai.com";
  const state = { token:host+"/uni-prom/detail?adId=99999999", link:host+"/?adId=11111111",
    history:[{receivedAt:100, tabs:[host+"/board-next?live_room_id=22222222&aavid=33333333"]},
      {receivedAt:500, url:host+"/board-next?live_room_id=44444444&aavid=55555555"}] };
  state.self = state;
  assert.equal(findAdContextFromState(state).adId, "11111111");
  assert.equal(findLiveContextFromState(state, "33333333").receivedAt, 100);
  assert.equal(findLiveContextFromState(state).liveRoomId, "44444444");
});

test("trigger interval and threshold boundaries", () => {
  const state = {config:{aiEnabled:true, highFiveMinSpend:90, targetRoi:5}, metrics:{fiveMinSpend:90, overallRoi:4.5}, lastAiCallAt:10};
  assert.equal(shouldCallAI(state, 300010), false);
  state.metrics.tasks = [{spend:81,budget:100,roi:2.9}];
  assert.equal(shouldCallAI(state, 300009), false);
  assert.equal(shouldCallAI(state, 300010), true);
  state.config.aiEnabled = false;
  assert.equal(shouldCallAI(state, 300010), false);
});

test("manual operations stay ordered when multiple attributes change", () => {
  const task = { id:"9", budget:100, targetRoi:5, spend:10, roi:5 };
  const prior = [task,{...task,id:"10"}];
  const now = [{...task,budget:120,targetRoi:4},{...task,id:"11"}];
  const events = detectManualOperations(prior,now,{ observedAt:1 });
  assert.deepEqual(events.map(e=>e.type),["user_create","user_end","user_adjust_budget","user_adjust_roi"]);
  assert.equal(events.at(-1).context.spendRatio,8.33);
});

test("provider adapters keep request formats, JSON fallback and failure results", async (t) => {
  const deepseek = require("../lib/deepseek");
  const claude = require("../lib/claude");
  const calls = [];
  const payload = {systemPrompt:"rules",userPayload:{n:1},model:"anthropic:custom",config:{aiModel:"config"}};
  const content = 'result {"reply":"ok","decision":"hold","reasoning":"wait","actions":[1]}';
  const raw = { choices:[{message:{content}}], content:[{text:content}] };
  const keys = ["DEEPSEEK_API_KEY", "ANTHROPIC_API_KEY"];
  for (const key of keys) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key]=previous; });
    process.env[key] = "offline";
  }
  const mock = t.mock.method(globalThis,"fetch", async (url, init) => {
    calls.push(JSON.parse(init.body));
    return {ok:true,json:async()=>raw};
  });
  assert.deepEqual(await deepseek.decide(payload), {decision:"hold",reasoning:"wait",actions:[1],raw});
  for (const model of [deepseek, claude]) assert.deepEqual(await model.chat(payload),{reply:"ok",actions:[1],raw});
  assert.deepEqual(calls.map(call=>call.model),["config","anthropic:custom","custom"]);
  assert.equal(calls[2].system, "rules");
  assert.equal(calls[0].messages[0].content,"rules");
  mock.mock.mockImplementation(async()=>({ok:false,status:429}));
  assert.deepEqual(await claude.chat(payload), {error:"Claude HTTP 429"});
  assert.deepEqual(await deepseek.decide(payload), {error:"DeepSeek HTTP 429"});
  mock.mock.mockImplementation(async()=>({ok:true,json:async()=>({choices:[{message:{content:"invalid"}}]})}));
  assert.deepEqual(await deepseek.chat(payload), {error:"DeepSeek response is not JSON"});
});
