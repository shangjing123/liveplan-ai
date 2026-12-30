const fs = require("fs");
const path = require("path");
const { DEFAULT_CDP_URL, listTabs, connect, scoreQianchuanTab, openTab } = require("./cdp-client");
const { actionKind, clickLabel, isCreateAction, normalizeMaterialIds, taskTabKind } = require("./action-fields");
const { ensureDir } = require("../lib/local-files");
const {
  buildPrepareTaskListExpression,
  buildExecuteExpression,
  buildHoverButtonExpression,
  buildFollowupExpression,
  buildPauseConfirmationExpression,
  buildVerifyPausedExpression,
  buildActiveTaskFilterExpression,
  buildCreateTaskExpression,
} = require("./expressions/actions");

function isVerifiedPauseResult(confirmation = {}, verification = {}) {
  return confirmation?.ok === true
    && confirmation.step === "pause_confirm_clicked"
    && verification?.ok === true
    && (/(调控暂停|已暂停|暂停中|调控结束|已结束)/.test(String(verification.status || ""))
      || verification.step === "pause_status_inferred_from_active_filter");
}

async function getOrOpenQianchuanClient(cdpUrl, targetUrl, expectedAccountId) {
  let tabs = await listTabs(cdpUrl);
  let tab = tabs
    .filter((item) => item.type === "page" && String(item.url || "").includes("qianchuan.jinritemai.com"))
    .filter((item) => !expectedAccountId || String(item.url || "").includes(`aavid=${expectedAccountId}`))
    .sort((a, b) => scoreQianchuanTab(b) - scoreQianchuanTab(a))[0];
  if (!tab) {
    tab = await openTab(cdpUrl, targetUrl);
  }
  const client = connect(tab.webSocketDebuggerUrl);
  await client.send("Page.enable");
  await client.send("Page.navigate", { url: targetUrl });
  await wait(2500);
  return { client, tab };
}

function createTargetUrl(action, expectedAccountId) {
  const accountId = expectedAccountId || action.payload?.accountId || process.env.QIANCHUAN_ACCOUNT_ID || "";
  if (action.type === "create_oneclick_task") {
    return `https://qianchuan.jinritemai.com/uni-prom/overall?aavid=${encodeURIComponent(accountId)}`;
  }
  const tab = action.type === "create_boost_task" ? "material" : "uni_task_center";
  return `https://qianchuan.jinritemai.com/uni-prom/detail?aavid=${encodeURIComponent(accountId)}&uniDetail=%7B%7D#uniDetail=${encodeURIComponent(JSON.stringify({ tb: tab }))}`;
}

function scoreActionTab(tab = {}, action = {}) {
  const url = String(tab.url || "");
  const title = String(tab.title || "");
  let score = 0;
  if (tab.type === "page") score += 10;
  if (url.includes("qianchuan.jinritemai.com")) score += 20;
  if (url.includes("/uni-prom/detail")) score += 80;
  if (url.includes("uni_task_center")) score += 80;
  if (url.includes("%22tb%22%3A%22uni_task_center%22") || url.includes('"tb":"uni_task_center"')) score += 80;
  if (title.includes("投放管理")) score += 20;
  if (url.includes("/uni-prom/overall")) score += 10;
  if (url.includes("/board-next") || title.includes("直播大屏")) score -= 120;
  if (isCreateAction(action.type)) score += scoreQianchuanTab(tab);
  return score;
}

async function executeCreateAction(action, options = {}) {
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const dataDir = options.dataDir;
  const expectedAccountId = options.expectedAccountId;
  const dryRun = options.dryRun === true;
  const targetUrl = createTargetUrl(action, expectedAccountId);
  const attempts = [];
  const { client, tab } = await getOrOpenQianchuanClient(cdpUrl, targetUrl, expectedAccountId);
  try {
    const beforeScreenshot = await capture(client, dataDir, action.id, "before");
    const run = await client.send("Runtime.evaluate", {
      expression: buildCreateTaskExpression(action, dryRun),
      returnByValue: true,
      awaitPromise: true,
    });
    const result = run.result?.value || {};
    attempts.push({ tabUrl: tab.url, title: tab.title, result, beforeScreenshot });
    const afterScreenshot = await capture(client, dataDir, action.id, dryRun ? "preview" : "after");
    client.close();
    if (dryRun) return { ok: result.ok === true, dryRun: true, wouldClick: result.wouldClick || "确定", wouldClickLabel: result.wouldClickLabel || "确定", attempts, result, beforeScreenshot, afterScreenshot };
    return { ok: result.ok === true, attempts, result, beforeScreenshot, afterScreenshot };
  } catch (error) {
    attempts.push({ tabUrl: tab.url, title: tab.title, error: error.message });
    try {
      attempts[attempts.length - 1].failureScreenshot = await capture(client, dataDir, action.id, "create-failed");
    } catch {}
    client.close();
    return { ok: false, error: error.message, attempts };
  }
}

async function previewTask(params = {}, options = {}) {
  const type = String(params.type || "");
  const allowed = new Set([
    "materialBoost",
    "materialCostControlPayRoi",
    "materialCostControlBid",
    "oneClickLift",
    "oneClickLiftPopularity",
    "liveScreenBoost",
    "liveScreenCostControl",
  ]);
  if (!allowed.has(type)) return { ok: false, error: "invalid_preview_task_type" };
  const oneclick = type === "oneClickLift" || type === "oneClickLiftPopularity";
  const liveScreenBoost = type === "liveScreenBoost";
  const liveScreenCostControl = type === "liveScreenCostControl";
  const isLiveScreen = liveScreenBoost || liveScreenCostControl;
  const costControl = type.startsWith("materialCostControl") || liveScreenCostControl;
  const bidMode = type === "materialCostControlBid";
  const requiresDuration = !costControl || liveScreenCostControl;
  const action = {
    id: `preview-${Date.now()}`,
    type: oneclick ? "create_oneclick_task" : "create_boost_task",
    payload: {
      materialId: normalizeMaterialIds(params.materialIds, params.materialId)[0] || undefined,
      materialIds: normalizeMaterialIds(params.materialIds, params.materialId),
      budget: Number(params.budget),
      durationHours: Number(params.durationHours),
      targetRoi: (oneclick || type === "materialBoost" || liveScreenBoost || liveScreenCostControl || bidMode) ? undefined : Number(params.targetRoi) || undefined,
      payRoi: undefined,
      bidPrice: bidMode ? Number(params.bidPrice) : undefined,
      boostType: oneclick ? type : type.startsWith("materialCostControl") ? "materialCostControl" : liveScreenCostControl ? "liveScreenCostControl" : liveScreenBoost ? "liveScreenBoost" : "materialBoost",
      useLiveRoomImage: oneclick || isLiveScreen,
    },
  };
  if (!Number.isFinite(action.payload.budget) || action.payload.budget <= 0) return { ok: false, error: "budget_required" };
  if (requiresDuration && (!Number.isFinite(action.payload.durationHours) || action.payload.durationHours <= 0)) return { ok: false, error: "duration_required" };
  if (costControl && !liveScreenCostControl && bidMode && (!Number.isFinite(action.payload.bidPrice) || action.payload.bidPrice <= 0)) return { ok: false, error: "bid_price_required" };
  if (costControl && !liveScreenCostControl && !bidMode && (!Number.isFinite(action.payload.targetRoi) || action.payload.targetRoi <= 0)) return { ok: false, error: "target_roi_required" };
  if (!oneclick && !isLiveScreen && !action.payload.materialIds.length) return { ok: false, error: "material_id_required" };
  const liveSourceScreenshot = action.payload.useLiveRoomImage ? await captureLiveBoardScreenshot(options, action.id) : "";
  const result = await executeCreateAction(action, { ...options, dryRun: true });
  return {
    ok: result.ok === true,
    error: result.error || result.result?.error || result.result?.steps?.at(-1)?.error || "task_preview_failed",
    detail: result,
    screenshotPath: result.afterScreenshot || result.beforeScreenshot || "",
    liveSourceScreenshot,
    beforeFailureScreenshot: result.attempts?.at(-1)?.failureScreenshot || result.beforeScreenshot || "",
    formSummary: {
      type,
      materialId: action.payload.materialId || "直播间画面",
      materialIds: action.payload.materialIds,
      budget: action.payload.budget,
      durationHours: requiresDuration ? action.payload.durationHours : null,
      targetRoi: action.payload.targetRoi || action.payload.payRoi || null,
      payRoi: action.payload.payRoi || null,
      bidPrice: action.payload.bidPrice || null,
    },
    result,
  };
}

async function captureLiveBoardScreenshot(options = {}, actionId = "preview") {
  const tabs = await listTabs(options.cdpUrl || DEFAULT_CDP_URL);
  const board = tabs.find((tab) => tab.type === "page" && String(tab.url || "").includes("/board-next"));
  if (!board?.webSocketDebuggerUrl || !options.dataDir) return "";
  const client = connect(board.webSocketDebuggerUrl);
  try {
    await client.send("Page.enable").catch(() => null);
    return await capture(client, options.dataDir, actionId, "live-source");
  } catch {
    return "";
  } finally {
    client.close();
  }
}

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function hoverRow(client, rowRect) {
  const x = Number(rowRect?.x);
  const y = Number(rowRect?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers: 0 });
  await wait(50);
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 2, y: y + 2, modifiers: 0 });
  await wait(50);
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers: 0 });
  await wait(350);
}

async function clickAt(client, rect) {
  const width = Number(rect?.width);
  const height = Number(rect?.height);
  const x = Number(rect?.x) + width / 2;
  const y = Number(rect?.y) + height / 2;
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return false;
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, modifiers: 0 });
  await wait(80);
  await client.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1, modifiers: 0 });
  await wait(80);
  await client.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1, modifiers: 0 });
  return true;
}

async function capture(client, dataDir, actionId, phase) {
  ensureDir(path.join(dataDir, "execution"));
  const shot = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const filename = `execution-${actionId}-${phase}-${Date.now()}.png`.replace(/[^\w.-]/g, "_");
  fs.writeFileSync(path.join(dataDir, "execution", filename), Buffer.from(shot.data || "", "base64"));
  return `/execution/${filename}`;
}

async function executeAction(action, options = {}) {
  if (isCreateAction(action.type)) return executeCreateAction(action, options);
  const cdpUrl = options.cdpUrl || DEFAULT_CDP_URL;
  const dataDir = options.dataDir;
  const expectedAccountId = options.expectedAccountId;
  const dryRun = options.dryRun === true;
  const firstRealExecute = options.firstRealExecute === true;
  const tabs = await listTabs(cdpUrl);
  const payload = action.payload || {};
  const taskNeedle = String(payload.taskId || payload.taskName || "").trim();
  if (!taskNeedle) throw new Error("missing_task_id_or_name");

  const candidates = tabs
    .filter((tab) => tab.type === "page" && String(tab.url || "").includes("qianchuan.jinritemai.com"))
    .filter((tab) => !expectedAccountId || String(tab.url || "").includes(`aavid=${expectedAccountId}`))
    .sort((a, b) => scoreActionTab(b, action) - scoreActionTab(a, action));
  const attempts = [];
  const tryTab = async (tab, preferredTabKind = taskTabKind(action)) => {
    const client = connect(tab.webSocketDebuggerUrl);
    try {
      await client.send("Page.enable").catch(() => null);
      const prepare = await client.send("Runtime.evaluate", {
        expression: buildPrepareTaskListExpression(action, preferredTabKind),
        returnByValue: true,
        awaitPromise: true,
      });
      const prepareValue = prepare.result?.value || {};
      const beforeScreenshot = await capture(client, dataDir, action.id, "before");
      const first = await client.send("Runtime.evaluate", {
        expression: buildExecuteExpression(action),
        returnByValue: true,
      });
      const firstValue = first.result?.value || {};
      const attempt = { tabUrl: tab.url, title: tab.title, preferredTabKind, prepare: prepareValue, first: firstValue, beforeScreenshot };
      attempts.push(attempt);
      if (!firstValue.ok) {
        attempt.failureScreenshot = await capture(client, dataDir, action.id, "locate-failed");
        client.close();
        return null;
      }
      await hoverRow(client, firstValue.rowRect);
      const hover = await client.send("Runtime.evaluate", {
        expression: buildHoverButtonExpression(action, dryRun, firstRealExecute),
        returnByValue: true,
        awaitPromise: true,
      });
      const hoverValue = hover.result?.value || {};
      attempt.hover = hoverValue;
      if (!hoverValue.ok) {
        attempt.failureScreenshot = await capture(client, dataDir, action.id, "hover-failed");
        client.close();
        return null;
      }
      if (dryRun) {
        client.close();
        const wouldClick = hoverValue.wouldClick || hoverValue.clickedText || "";
        return { ok: true, dryRun: true, wouldClick, wouldClickLabel: hoverValue.wouldClickLabel || clickLabel(wouldClick), attempts, result: hoverValue, beforeScreenshot };
      }
      const openedAt = Date.now();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const kind = actionKind(action.type);
      const confirmRequired = ["pause_task", "end_task"].includes(action.type);
      const valueOrError = (response, fallbackError) => {
        const value = response?.result?.value;
        if (value && typeof value === "object") return value;
        const detail = String(response?.exceptionDetails?.exception?.description || response?.exceptionDetails?.text || "").replace(/\s+/g, " ").trim();
        return { ok: false, error: detail ? `${fallbackError}:${detail.slice(0, 240)}` : fallbackError };
      };
      let followValue = {};
      let verificationValue = {};
      if (confirmRequired) {
        const confirmation = await client.send("Runtime.evaluate", {
          expression: buildPauseConfirmationExpression(action),
          returnByValue: true,
          awaitPromise: true,
        });
        followValue = valueOrError(confirmation, "pause_confirmation_evaluation_failed");
        if (followValue.ok === true) {
          if (followValue.confirmationStillOpen === true) {
            const nativeClickApplied = await clickAt(client, followValue.confirmRect);
            followValue = { ...followValue, nativeClickApplied };
            await wait(900);
          }
          const verification = await client.send("Runtime.evaluate", {
            expression: buildVerifyPausedExpression(action),
            returnByValue: true,
            awaitPromise: true,
          });
          verificationValue = valueOrError(verification, "pause_status_verification_evaluation_failed");
          if (verificationValue.error === "task_still_active") {
            await client.send("Page.reload", { ignoreCache: false });
            await wait(1800);
            const afterReload = await client.send("Runtime.evaluate", {
              expression: buildVerifyPausedExpression(action),
              returnByValue: true,
              awaitPromise: true,
            });
            verificationValue = {
              ...valueOrError(afterReload, "pause_status_verification_evaluation_failed"),
              reloadedAfterPause: true,
            };
          }
          if (verificationValue.error === "pause_status_not_verified" && followValue.nativeClickApplied === true) {
            const activeFilter = await client.send("Runtime.evaluate", {
              expression: buildActiveTaskFilterExpression(),
              returnByValue: true,
            });
            const activeFilterValue = valueOrError(activeFilter, "pause_active_filter_evaluation_failed");
            if (activeFilterValue.ok === true) {
              verificationValue = {
                ok: true,
                step: "pause_status_inferred_from_active_filter",
                status: "已从调控中列表移除",
                inferredFromActiveFilter: true,
                activeFilter: activeFilterValue,
              };
            }
          }
        }
      } else {
        const follow = await client.send("Runtime.evaluate", {
          expression: buildFollowupExpression(action, openedAt),
          returnByValue: true,
          awaitPromise: true,
        });
        followValue = valueOrError(follow, "followup_evaluation_failed");
        if (followValue.warning === "confirm_dialog_not_visible") {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          const retry = await client.send("Runtime.evaluate", {
            expression: buildFollowupExpression(action, openedAt),
            returnByValue: true,
            awaitPromise: true,
          });
          followValue = valueOrError(retry, "followup_evaluation_failed");
        }
      }
      const afterScreenshot = await capture(client, dataDir, action.id, "after");
      client.close();
      const editRequired = ["budget", "duration", "roi"].includes(kind);
      let followupError = followValue.ok === false ? followValue.error || "followup_failed" : "";
      if (!followupError && confirmRequired && !isVerifiedPauseResult(followValue, verificationValue)) {
        followupError = verificationValue.error || "pause_status_not_verified";
      }
      if (!followupError && editRequired && followValue.warning) {
        followupError = followValue.warning || "edit_dialog_not_visible";
      }
      if (!followupError && editRequired && followValue.inputChanged !== true) {
        followupError = "edit_input_not_changed";
      }
      if (!followupError && editRequired && followValue.step !== "confirmed_dialog") {
        followupError = followValue.warning || "edit_confirm_not_clicked";
      }
      if (followupError) {
        return { ok: false, error: followupError, attempts, result: hoverValue, followup: followValue, verification: verificationValue, beforeScreenshot, afterScreenshot };
      }
      return { ok: true, attempts, result: hoverValue, followup: followValue, verification: verificationValue, beforeScreenshot, afterScreenshot };
    } catch (error) {
      attempts.push({ tabUrl: tab.url, title: tab.title, error: error.message });
      client.close();
      return null;
    }
  };
  for (const tab of candidates) {
    const result = await tryTab(tab);
    if (result) return result;
    if (taskTabKind(action) !== "oneclick") continue;
    const fallbackKindResult = await tryTab(tab, "material");
    if (fallbackKindResult) return fallbackKindResult;
  }
  const targetUrl = createTargetUrl(action, expectedAccountId);
  const opened = await openTab(cdpUrl, targetUrl);
  await wait(2500);
  const fallbackResult = await tryTab(opened);
  if (fallbackResult) {
    fallbackResult.openedFallbackTab = true;
    return fallbackResult;
  }
  return { ok: false, error: "action_target_not_found_or_not_clickable", attempts };
}

module.exports = { executeAction, previewTask, isVerifiedPauseResult, buildFollowupExpression, buildCreateTaskExpression, buildPauseConfirmationExpression, buildActiveTaskFilterExpression };
