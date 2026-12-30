const DEFAULT_INTERVAL = 5 * 60 * 1000;

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function taskNeedsReview(task, fallbackTarget) {
  const target = num(task.targetRoi) ?? fallbackTarget;
  return num(task.spend) > num(task.budget) * 0.8 && num(task.roi) < target * 0.6;
}

function shouldCallAI(state, now) {
  const config = state.config || {};
  if (config.aiEnabled !== true) return false;
  const elapsed = now - (state.lastAiCallAt || 0);
  if (elapsed < (config.aiMinIntervalMs || DEFAULT_INTERVAL)) return false;

  const metrics = state.metrics || {};
  const spend = num(metrics.fiveMinSpend ?? state.fiveMinSpend);
  if (spend > config.highFiveMinSpend) return true;
  const roi = num(metrics.overallRoi);
  if (roi !== null && Math.abs(roi - config.targetRoi) > 0.5) return true;
  return (metrics.tasks || []).some((task) => taskNeedsReview(task, config.targetRoi));
}

module.exports = { shouldCallAI };
