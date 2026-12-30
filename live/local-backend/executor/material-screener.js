const { runMaterialCollector } = require("./material-collector");
const { supportsScreen, selectMaterials } = require("./material-ranking");

let consecutiveFailures = 0;
let paused = false;
let pausedAt = 0;
const PAUSE_RESET_MS = 5 * 60 * 1000;

async function screenMaterials(type, manualIds = [], options = {}) {
  if (paused) {
    if (Date.now() - pausedAt >= PAUSE_RESET_MS) {
      resetMaterialScreener();
    } else {
      const retryInSeconds = Math.ceil((PAUSE_RESET_MS - (Date.now() - pausedAt)) / 1000);
      return { ok: false, error: "material_screener_paused_after_3_failures", paused: true, retryInSeconds, materials: [] };
    }
  }
  if (!supportsScreen(type)) return { ok: false, error: "invalid_screen_type", materials: [] };

  // Reuse the isolated CDP material route. It includes randomized 500-760ms
  // delays and one cache-bypass retry, so screening never touches task tabs.
  const result = await runMaterialCollector({
    cdpUrl: options.cdpUrl,
    accountId: options.accountId,
    maxPages: 1,
  });
  if (!result.ok) {
    consecutiveFailures += 1;
    if (consecutiveFailures >= 3) {
      paused = true;
      pausedAt = Date.now();
    }
    return { ok: false, error: result.error || "material_screen_failed", paused, materials: [] };
  }

  consecutiveFailures = 0;
  const all = Array.isArray(result.materials) ? result.materials : [];
  return {
    ok: true,
    type,
    source: "material_table_dom",
    total: all.length,
    materials: selectMaterials(type, all, manualIds),
    warnings: result.warnings || [],
  };
}

function resetMaterialScreener() {
  consecutiveFailures = 0;
  paused = false;
  pausedAt = 0;
}

module.exports = { screenMaterials, resetMaterialScreener };
