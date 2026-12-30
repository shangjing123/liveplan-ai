const { listTabs, scoreQianchuanTab, openTab } = require("./cdp-client");

function extractLiveContext(tabs = []) {
  for (const tab of tabs) {
    const url = String(tab.url || "");
    if (!url.includes("qianchuan.jinritemai.com")) continue;
    const rid = url.match(/live_room_id=(\d+)/);
    if (!rid) continue;
    const aid = url.match(/anchorId=(\d+)/);
    return { liveRoomId: rid[1], anchorId: aid ? aid[1] : "" };
  }
  return null;
}

function buildBoardUrl(context = {}, accountId = "") {
  if (!context.liveRoomId) return "";
  const params = new URLSearchParams({
    live_room_id: context.liveRoomId,
    aavid: accountId,
    fromModule: "uni_promotion_v2",
  });
  if (context.anchorId) params.set("anchorId", context.anchorId);
  return `https://qianchuan.jinritemai.com/board-next?${params.toString()}`;
}

async function ensureBoardTab(cdpUrl, accountId) {
  const tabs = await listTabs(cdpUrl);
  const existing = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com/board-next"))
    .sort((a, b) => scoreQianchuanTab(b) - scoreQianchuanTab(a))[0];
  if (existing?.webSocketDebuggerUrl) return existing;
  const context = extractLiveContext(tabs);
  const url = buildBoardUrl(context || {}, accountId);
  if (!url) throw new Error("board_live_context_missing");
  return openTab(cdpUrl, url);
}

module.exports = {
  extractLiveContext,
  buildBoardUrl,
  ensureBoardTab,
};
