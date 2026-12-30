import { createSimulation } from "./simulation.js";

const chapters = [
  [0, "实时看板", "全场达标，哪里出了问题？"],
  [23.063, "投放规则", "核对目标与暂停条件"],
  [41.001, "开播趋势", "分时比较消耗与成交"],
  [58.142, "任务对比", "找到低效的街拍短片"],
  [71.692, "模拟分析", "查看示例问答"],
  [82.438, "人工审批", "核对任务编号，审批暂停建议"],
  [100.99, "调控记录", "确认 Dry Run 结果"],
  [112.614, "下播复盘", "回顾全场，练习追加预算"],
];
const asset = name => new URL(name, import.meta.url).href;
const byId = id => document.getElementById(id);

// A basic static server may return a complete file even for a range request.
// Give those browsers a seekable local copy, only when the player is opened.
async function videoSource() {
  const url = asset("walkthrough.mp4");
  try {
    const head = await fetch(url, { method: "HEAD", credentials: "omit" });
    if (head.ok && head.headers.get("accept-ranges") !== "bytes") {
      const response = await fetch(url, { credentials: "omit" });
      if (response.ok) return URL.createObjectURL(new Blob([await response.blob()], { type: "video/mp4" }));
    }
  } catch {
    // Native playback can still work if the host disallows HEAD requests.
  }
  return url;
}

function createPlayer() {
  const dialog = document.createElement("dialog");
  dialog.className = "demo-player";
  dialog.setAttribute("aria-labelledby", "demoTitle");
  dialog.innerHTML = `
    <header><h2 id="demoTitle">羽绒服专场 · 找出低效素材</h2>
      <button type="button" aria-label="关闭视频">×</button>
    </header>
    <div class="demo-screen">
      <video controls playsinline preload="metadata" aria-label="直播实时投流演示"></video>
      <nav aria-label="视频章节"></nav>
    </div>
    <footer>
      <p>试一试，给「试穿实测」追加 200 元预算，再到「调控学习」核对演练记录。</p>
      <button type="button">进入模拟看板</button>
    </footer>`;
  document.body.append(dialog);
  const video = dialog.querySelector("video");
  const list = dialog.querySelector("nav");
  let source;
  const buttons = chapters.map(([start, title, description]) => {
    const button = document.createElement("button");
    const label = new Date(start * 1000).toISOString().slice(14, 19);
    button.innerHTML = `<time>${label}</time><span>${title}<small>${description}</small></span>`;
    button.onclick = async () => {
      await source;
      if (!dialog.open) return;
      video.currentTime = start;
      video.play().catch(() => {}); // Native controls remain available on restricted browsers.
    };
    list.append(button);
    return button;
  });
  const update = () => {
    const active = chapters.findLastIndex(([time]) => time <= video.currentTime + 0.01);
    buttons.forEach((button, index) => button.setAttribute("aria-current", String(active === index)));
  };
  update();
  video.ontimeupdate = update;
  dialog.querySelectorAll("header button, footer button").forEach(button => button.onclick = () => dialog.close());
  dialog.onclose = () => video.pause();
  return () => {
    if (!source) {
      video.poster = asset("cover.jpg");
      source = videoSource().then(url => { video.src = url; });
    }
    dialog.showModal();
  };
}

export function setupDemo({ showVideo, applyView, refresh }) {
  document.title = "LivePlan AI · 投流模拟演示";
  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = asset("demo.css");
  document.head.append(style);
  const toolbar = document.createElement("div");
  toolbar.className = "demo-tools";
  toolbar.innerHTML = `
    <span title="仅在此页演练，刷新后重置">模拟数据 · 不扣费</span>
    <button id="demoVideo" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.8v10.4L13 8Z"/></svg>演示视频</button>
    <button id="demoEnd" type="button">模拟下播</button>
    <button id="demoReset" type="button" title="清空本轮演练，重新开播">重置</button>`;
  const nav = document.querySelector(".lp-nav");
  nav.after(toolbar);
  // Only the Node server serves the live console at this short path.
  if (location.pathname === "/preview.html") {
    const liveLink = document.createElement("a");
    liveLink.textContent = "本地调控台";
    liveLink.title = "离开模拟演示，打开本地千川调控台";
    liveLink.href = window.frameElement?.id === "liveWorkspace" ? new URL("#live", window.parent.location.href) : "./preview.html";
    liveLink.target = "_top";
    toolbar.append(liveLink);
  }
  const note = document.createElement("div");
  note.className = "demo-note";
  note.setAttribute("role", "status");
  document.body.append(note);
  let timer;
  const simulation = createSimulation({
    notify(message) {
      note.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(() => note.textContent = "", 3000);
    },
  });

  // No configuration secrets, external actions or real execution in the training environment.
  for (const selector of [
    "#dingtalkConfigPanel", "#saveDeepseekKey", ".ai-takeover-row", "#armed-once-panel",
    "#initTabsBtn", "#deepseekKeyInput", "#aiModelInput", "#aiIntervalInput",
  ]) {
    const node = document.querySelector(selector);
    const section = node.closest("label") || node;
    section.hidden = true;
    section.inert = true;
  }
  document.querySelector('[data-exec-mode="auto"]').disabled = true;
  document.querySelector("#aiLogList").closest("section").querySelector(".badge").textContent = "演示规则";
  byId("aiDialog").querySelector(".eyebrow").textContent = "AI 决策 · 模拟审批";
  byId("aiChatPanel").querySelector(".ai-chat-head span").textContent = "使用模拟数据与预设回复";
  byId("demoReset").onclick = () => {
    history.scrollRestoration = "manual";
    location.reload();
  };
  byId("demoEnd").onclick = async () => {
    simulation.end();
    byId("aiChatPanel").classList.remove("open");
    applyView("monitor");
    await refresh();
    document.body.classList.add("demo-ended");
    byId("demoEnd").textContent = "查看复盘";
    byId("manualActionForm").inert = true;
    byId("dailyReviewSection").scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  const openPlayer = createPlayer();
  byId("demoVideo").onclick = openPlayer;
  if (showVideo) {
    const url = new URL(location.href);
    url.searchParams.delete("video");
    history.replaceState(null, "", url);
    openPlayer();
  }
  return simulation;
}
