// One independent broadcast per dashboard document. No disk, browser storage or HTTP.
export function createSimulation({
  elapsed,
  delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  notify = () => {},
} = {}) {
  const epoch = performance.now();
  const elapsedMs = elapsed ?? (() => performance.now() - epoch);
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  // A fixed local-time scenario keeps the charts, live window and narration in sync.
  const start = +new Date(2026, 11, 18, 18),
    day = "2026-12-18";
  const recordedMinutes = 135;
  const openingFrame = start + recordedMinutes * 60000;
  let endedAt = 0;
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [Clock.now()]));
    }
    static now() {
      return endedAt || openingFrame + Math.floor(elapsedMs());
    }
  }
  function end() {
    if (endedAt) return;
    endedAt = Clock.now();
    for (const action of actions) if (action.status === "pending_review") action.status = "expired";
  }
  const sop = {
    category: "冬季女装 · 羽绒服",
    targetRoi: 6.5,
    boostRatioLimit: 30,
    maxBudgetIncrease: 200,
    roiStep: 0.2,
    avgOrderValue: 269,
    grossMargin: 48,
    returnRate: 22,
    openTime: "18:00",
    closeTime: "23:00",
    shiftTimes: ["19:30", "21:00"],
    scenarioRules:
      "先核对最近 5 分钟消耗和全场 ROI，再按素材拆解。\n换播前后 5 分钟，观察自然流量变化，暂缓加量。",
    pauseCondition: "单条消耗超过 300 元，且 ROI 低于目标的一半，提交暂停建议。",
    increaseCondition: "ROI 高于目标的 1.2 倍，且预算已消耗 70% 以上时，考虑追加 200 元。",
    lowerRoiCondition: "流量持续偏低时先核对库存和主播节奏。",
    autonomousBoostRules: "本场按审批流程演练，所有建议均需人工核对。",
    faq: [
      {
        category: "素材诊断",
        items: [
          { q: "全场达标，还需要看素材吗？", a: "需要。对比单条消耗、成交与预算进度，避免平均值掩盖低效任务。" },
        ],
      },
    ],
  };
  const cfg = {
    investmentSop: sop,
    openTime: "18:00",
    closeTime: "23:00",
    aiEnabled: true,
    aiMinIntervalMs: 300000,
    actionMode: "review",
    executorDryRun: true,
    autoCollectEnabled: true,
    aiAutoCollectEnabled: true,
    targetRoi: 6.5,
  };
  const rows = [
    ["试穿实测 · 主推款", "materialBoost", 720, 1000, 8.4, 0.068],
    ["街拍短片 · 测试款", "materialBoost", 420, 800, 2.1, 0.045],
    ["细节展示 · 锁温面料", "materialCostControl", 224, 600, 6.83, 0.029],
    ["晚场引流 · 直播间", "oneClickLift", 148, 500, 5.62, 0.021],
  ].map(([name, taskType, spend, budget, roi, speed], i) => ({
    taskId: "88002600100" + (i + 1),
    name,
    taskType,
    spend,
    budget,
    roi,
    speed,
    status: "调控中",
  }));
  const actions = [],
    logs = [],
    messages = [{ role: "assistant", content: "本场为模拟直播。点上方快捷问题，查看基于当前数据的示例分析。" }];
  const two = (n) => n.toFixed(2),
    round = (n) => +two(n),
    sum = (a, k) => a.reduce((s, p) => s + p[k], 0);

  let lastAi = start + 133 * 60000,
    seq = 0;
  // Both the chart and the cumulative totals are derived from the same minute series.
  // The last five completed minutes show rising cost and falling revenue.
  function minute(i) {
    let cost = 39 + 7 * Math.sin(i * 0.19) + 4 * Math.cos(i * 0.5) + 6 * Math.sin(i * 0.8) + i * 0.049;
    let roi = 7.09 + 1.22 * Math.sin(i * 0.34) + 0.5 * Math.cos(i * 0.92);
    if (i >= 130 && i < 135) {
      cost = 47 + (i - 130) * 5;
      roi = 5.65 - (i - 130) * 0.74;
    }
    if (i >= 135 && i < 146) {
      cost = 65 + (i - 135) * 2;
      roi = 3.1 + 0.1 * Math.sin(i);
    }
    return { ts: start + i * 60000, cost: round(cost), revenue: round(cost * roi) };
  }
  const points = Array.from({ length: recordedMinutes }, (_, i) => minute(i));
  function liveData() {
    const now = Clock.now(),
      seconds = Math.floor((now - openingFrame) / 3000) * 3,
      count = recordedMinutes + Math.floor(seconds / 60);
    while (points.length < count) points.push(minute(points.length));
    const current = minute(count),
      fraction = (seconds % 60) / 60,
      part = current.cost * fraction,
      partialSale = (current.revenue * Math.floor(fraction * 2)) / 2;
    const m = points.slice(-5),
      rev = sum(points, "revenue") + partialSale,
      cost = sum(points, "cost") + part;
    const orders = Math.round(rev / 269),
      viewers = 12360 + Math.floor(seconds * 2.3);
    const tasks = rows.map((t) => {
      const spend = round(Math.min(t.budget, t.spend + seconds * t.speed));
      return { ...t, spend, dealAmount: round(spend * t.roi), status: spend >= t.budget ? "已完成" : t.status };
    });
    const boost = sum(tasks, "spend"),
      base = cost - boost,
      hour = points.filter((p) => p.ts >= start + Math.floor(count / 60) * 3600000),
      hc = sum(hour, "cost") + part;
    const metrics = {
      overallCost: cost,
      overallRoi: rev / cost,
      dealAmount: rev,
      baseSpend: base,
      gpm: (rev * 1000) / viewers,
      boostRatio: (boost / cost) * 100,
      currentHourRoi: (sum(hour, "revenue") + partialSale) / (hc || 1),
      currentHourCost: hc,
      watchDealRate: (100 * orders) / viewers,
      hourSegmentBaseSpend: hc * 0.756,
      hourSegmentBoostRatio: 24.4,
      totalViewers: viewers,
      onlineCount: Math.round(836 + 58 * Math.sin(seconds / 15) + 13 * Math.sin(seconds * 0.72)),
      exposureWatchRate: 12.8 + Math.sin(seconds / 32) * 0.23,
      tasks,
    };
    const assistMetrics = { orderCount: orders, orderCost: cost / orders };
    const metricSources = Object.fromEntries(
      Object.keys({ ...metrics, ...assistMetrics }).map((k) => [
        k,
        { source: "模拟直播", receivedAt: now, status: "ok" },
      ]),
    );
    const selected = Number(storage.getItem("trendGranularity"));
    const step = [1, 5, 30].includes(selected) ? selected : 5,
      history = [];
    for (let i = 0; i < points.length; i += step) {
      const pts = points.slice(i, i + step);
      history.push({ ts: pts[0].ts, cost: sum(pts, "cost"), revenue: sum(pts, "revenue") });
    }
    const five = sum(m, "cost");
    const data = {
      metrics,
      assistMetrics,
      metricSources,
      config: cfg,
      actions,
      updatedAt: now,
      lastAiCallAt: lastAi,
      liveLifecycle: { dayKey: day, status: endedAt ? "off_air" : "live" },
      fiveMinSpend: five,
      fiveMinRevenue: sum(m, "revenue"),
      boardTrend: { points: history, granularity: step },
      taskSource: { receivedAt: now, status: "ok", source: "模拟任务流" },
      visualCapture: {
        mode: "auto_collect",
        status: "ok",
        title: "羽绒服专场 · 模拟采集",
        collectedAt: now,
        metricsUpdated: true,
        taskScan: { tasks },
        pages: [{ label: "模拟大屏" }, { label: "任务中心", tasks }],
      },
      taskCollectStatus: {
        completed: tasks.length,
        total: tasks.length,
        details: tasks.map((t) => ({
          status: "complete",
          taskName: t.name,
          stepStatus: { [t.taskType === "oneClickLift" ? "oneclick_lift" : "material_boost"]: "ok" },
        })),
      },
    };
    if (endedAt) {
      const peak = Math.max(...points.map((p, i) => sum(points.slice(Math.max(0, i - 4), i + 1), "cost")));
      data.dailyReview = {
        dayKey: day,
        status: "ready",
        metrics: { ...metrics, totalCost: cost, boostSpend: boost, maxFiveMinSpend: peak },
        tasks: { total: tasks.length, active: tasks.filter((t) => t.status === "调控中").length },
        dataCoverage: { snapshots: Math.floor((now - start) / 3000), trendPoints: points.length },
        notes: [
          `全场 ROI ${two(rev / cost)}，目标 ${two(cfg.targetRoi)}。试穿实测 ROI 8.40，街拍短片 ROI 2.10。`,
          `追投占比 ${two((boost / cost) * 100)}%，本场上限 ${cfg.investmentSop.boostRatioLimit}%。下场先检查街拍的商品露出和成交路径。`,
          `本场完成 ${actions.filter((a) => a.status === "executed").length} 次审批演练，未向平台提交任何操作。`,
        ],
      };
    }
    return data;
  }
  function answer(q, d) {
    const m = d.metrics,
      t = m.tasks[1],
      s = cfg.investmentSop,
      lead = "**模拟分析**　";
    if (/低效|最低|街拍/.test(q))
      return (
        lead +
        "素材对比\n- 街拍短片 ROI **2.10**，消耗 **" +
        two(t.spend) +
        " 元**，成交 " +
        two(t.dealAmount) +
        " 元。\n- 试穿实测 ROI **8.40**，本场目标 " +
        two(cfg.targetRoi) +
        "。\n\n" +
        (t.roi < cfg.targetRoi / 2
          ? "街拍已花费超过 300 元，ROI 低于目标的一半。建议核对后提交暂停审批。"
          : "按当前目标，街拍暂未触发示例暂停规则。")
      );
    if (/追投|预算/.test(q))
      return (
        lead +
        "追投占比 **" +
        two(m.boostRatio) +
        "%**，上限 " +
        s.boostRatioLimit +
        "%。试穿实测已消耗 " +
        two(m.tasks[0].spend) +
        " 元，预算 1,000 元。可在任务行点击「加预算」演练。"
      );
    if (/风险/.test(q))
      return (
        lead +
        "订单成本 " +
        two(d.assistMetrics.orderCost) +
        " 元，追投占比 " +
        two(m.boostRatio) +
        "%。街拍短片的 ROI 为 2.10，建议复核该素材。"
      );
    return (
      lead +
      "当前 ROI **" +
      two(m.overallRoi) +
      "**，目标 " +
      two(cfg.targetRoi) +
      "。累计成本 " +
      two(m.overallCost) +
      " 元，净成交 " +
      two(m.dealAmount) +
      " 元，共 " +
      d.assistMetrics.orderCount +
      " 单。\n\n演示版仅提供盘况、追投、低效任务和风险四类模板回复。"
    );
  }
  function makeAction(p, source, reason, createdAt = Clock.now()) {
    const task = rows.find((t) => t.taskId === p.taskId);
    if (p.budgetIncrease && task) p.budget = round(task.budget + p.budgetIncrease);
    const a = {
      source,
      createdAt,
      id: "demo-" + ++seq,
      expiresAt: createdAt + 900000,
      status: "pending_review",
      type: p.actionType,
      payload: p,
      reason,
      title: (task?.name || p.command || "本场任务") + " · 仅模拟审批",
    };
    actions.unshift(a);
    return a;
  }
  async function request(url, opt = {}) {
    const path = url.split("?")[0].replace(/^\/api\//, ""),
      p = JSON.parse(opt.body || "{}");
    const ok = (x = {}) => Response.json(x),
      fail = (error = "演示版未接入此服务") => Response.json({ error }, { status: 403 });

    if (path === "dashboard.php") return ok(liveData());
    if (path === "config") {
      if (
        (p.executorDryRun !== undefined && p.executorDryRun !== true) ||
        (p.actionMode && p.actionMode !== "review")
      )
        return fail("仅支持模拟审批");
      for (const key of ["investmentSop", "targetRoi", "aiEnabled", "autoCollectEnabled", "aiAutoCollectEnabled"])
        if (key in p) cfg[key] = p[key];
      if (p.targetRoi > 0) cfg.investmentSop.targetRoi = p.targetRoi;
      if (p.investmentSop?.targetRoi > 0) cfg.targetRoi = Number(p.investmentSop.targetRoi);
      return ok({ config: cfg });
    }

    if (path === "health-check/auto-fix") return ok();
    if (path === "health-check")
      return ok({
        score: 100,
        level: "ok",
        collectors: ["模拟大屏", "分时趋势", "订单数据", "任务明细"].map((label) => ({
          label,
          ageMs: 1000,
          level: "ok",
        })),
      });
    if (path === "task-collect/status") return ok({});
    if (path === "ai-log") return ok({ logs });
    if (path === "learning-log.php") {
      const cost = liveData().fiveMinSpend;
      return ok({
        logs: [
          {
            receivedAt: Clock.now(),
            fiveMinSpend: cost,
            rulesEvaluated: [{ name: "live_window", triggered: true }],
          },
        ],
      });
    }
    if (path === "board-trend/run" || path === "review/daily/run") return ok();
    if (path.startsWith("visual/")) {
      notify("已读取当前模拟数据");
      return ok({ visualCapture: liveData().visualCapture });
    }
    if (path === "ai/memory") return ok({ memory: { messages } });
    if (path === "ai/memory/clear") {
      messages.length = 0;
      return ok();
    }
    if (path === "ai/chat") {
      await delay(550);
      const reply = answer(p.message, liveData());
      messages.push({ role: "user", content: p.message }, { role: "assistant", content: reply });
      return ok({ reply });
    }
    if (endedAt) return fail("本场已结束，点击顶部重置");
    if (path === "ai/trigger") {
      await delay(2660);
      if (endedAt) return fail("本场已结束，点击顶部重置");
      const t = liveData().metrics.tasks[1],
        ts = Clock.now();
      lastAi = ts;
      const hit = t.roi < cfg.targetRoi / 2 && t.spend > 300 && t.status === "调控中";
      const reasoning =
        "模拟建议 · 羽绒服专场\n诊断：街拍短片已花费 " +
        two(t.spend) +
        " 元，ROI 仅 2.10。目标为 " +
        two(cfg.targetRoi) +
        "，检查线为 " +
        two(cfg.targetRoi / 2) +
        "。\n动作：" +
        (hit ? "建议暂停街拍短片，保留试穿实测。审批仅作演练。" : "当前未触发暂停条件，继续观察。");
      const result = {
        decision: hit ? "act" : "observe",
        reasoning,
        actions: hit
          ? [
              makeAction(
                { actionType: "pause_task", taskId: t.taskId, taskName: t.name },
                "ai",
                "街拍短片 ROI 低于目标的一半，且消耗超过 300 元。仅作模拟审批。",
                ts,
              ),
            ]
          : [],
        collect: { status: "ok", metricsUpdated: true },
      };
      logs.unshift({ ts, result });
      return ok({ ai: result });
    }
    if (path === "action/command") {
      if (!["create_boost_task", "create_oneclick_task"].includes(p.actionType)) {
        const task = rows.find((t) => t.taskId === p.taskId || t.taskId === p.taskName || t.name === p.taskName);
        if (!task) return fail("请使用看板中的模拟任务名称或 ID");
        p.taskId = task.taskId;
        p.taskName = task.name;
      }
      return ok({ action: makeAction(p, "manual", "手动调控演练。请核对参数，审批后在「调控学习」查看记录。") });
    }
    if (["action/batch-approve", "action/approve", "action/reject", "action/execute"].includes(path)) {
      if (p.forceReal) return fail();
      const items = actions.filter((a) => (p.ids || [p.id]).includes(a.id) && a.status === "pending_review");
      if (!items.length) return fail("本条动作已处理");
      const reject = path === "action/reject";
      for (const a of items) {
        a.status = reject ? "rejected" : "executed";
        if (reject) a.reason += " 拒绝原因：" + (p.reason || "未填写");
        else a.execution = { ok: true, dryRun: true };
      }
      notify(reject ? "已拒绝模拟动作" : "演练完成 · 前往「调控学习」查看记录");
      return ok({ executions: items.map((a) => a.execution), executionResult: items[0].execution });
    }
    return fail();
  }

  return { storage, Clock, request, end };
}
