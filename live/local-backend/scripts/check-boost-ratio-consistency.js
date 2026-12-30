const assert = require("node:assert/strict");
const { calcBoostRatio, chooseBaseSpendCandidate } = require("../lib/spend-metrics");

const screenshotOverallCost = 2299.35;
const screenshotBaseSpend = 1856.94;
const staleOverviewBaseSpend = 1048.46;

const chosen = chooseBaseSpendCandidate(screenshotOverallCost, [
  { value: staleOverviewBaseSpend, source: "stale_overview", receivedAt: 1783618200000 },
  { value: screenshotBaseSpend, source: "plan_collector", receivedAt: 1783618343000 },
]);

assert(chosen, "base spend candidate should be selected");
assert.strictEqual(chosen.value, screenshotBaseSpend);

const ratio = calcBoostRatio(screenshotOverallCost, chosen.value);
assert.strictEqual(ratio, 19.24);

for (const [total, base, expected] of [
  [0, 2, null], [10, 11, null], [10, 0, null], [10, 10, 0], ["1,000", "600", 40],
]) {
  assert.equal(calcBoostRatio(total, base), expected);
}
assert.equal(chooseBaseSpendCandidate(100, [{ value: 103 }]), null);

console.log(JSON.stringify({
  ok: true,
  overallCost: screenshotOverallCost,
  baseSpend: chosen.value,
  boostRatio: ratio,
  formula: "(综合成本 - 基础消耗) / 综合成本",
}));
