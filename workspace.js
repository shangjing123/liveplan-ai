// Keep proposal edits while switching views. The dashboard owns its own data source.
const proposal = document.getElementById('proposalWorkspace');
const live = document.getElementById('liveWorkspace');
const nav = document.querySelector('.lp-nav');
const home = new URL('./index.html', import.meta.url);
const app = new URL('./app.html', import.meta.url);
const embedded = window.parent !== window && window.frameElement?.id === 'liveWorkspace';
const demo = !proposal && new URLSearchParams(location.search).has('demo');
const workspace = embedded ? window.parent.location.href : app;
nav.innerHTML = `
  <a class="lp-home" href="${home}" target="_top" title="项目介绍" aria-label="LivePlan AI 项目介绍">
    <span class="lp-mark">LP</span><span class="lp-wordmark">LivePlan AI</span>
  </a>
  <div class="lp-tabs">
    <a href="${proposal ? '#plan' : new URL('#plan', workspace)}" target="_top" ${proposal ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4"/></svg>
      全案提案
    </a>
    <a href="${proposal ? '#live' : '#'}" ${proposal ? '' : 'aria-current="page"'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>
      直播实时投流
    </a>
  </div>
  ${demo ? '' : `<a class="lp-demo" target="_top" href="${proposal ? '#demo' : new URL('#demo', workspace)}" aria-label="模拟演示，使用虚拟投流数据">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.8v10.4L13 8Z"/></svg>模拟演示
  </a>`}`;

if (live) {
  const planTitle = document.title;
  function switchWorkspace() {
    const video = location.hash === '#demo-video';
    const simulated = video || location.hash === '#demo';
    const streaming = simulated || location.hash === '#live';
    proposal.hidden = streaming;
    live.hidden = !streaming;
    document.title = simulated ? 'LivePlan AI · 投流模拟演示' : streaming ? 'LivePlan AI · 千川实时调控台' : planTitle;
    if (!streaming) {
      live.contentDocument?.querySelector('video')?.pause();
      return;
    }
    // Use a document navigation, not just a hash change, to discard the other
    // mode's timers, storage bindings and session when the data source changes.
    const view = simulated ? 'demo' : 'live';
    if (live.dataset.view !== view || video) {
      live.dataset.view = view;
      const src = video ? './preview.html?demo&video' : simulated ? './preview.html?demo' : './preview.html';
      live.contentWindow.location.replace(new URL(src, location.href));
      if (video) history.replaceState(null, '', '#demo');
    }
  }
  window.addEventListener('hashchange', switchWorkspace);
  switchWorkspace();
}
