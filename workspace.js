// Keep the proposal document in memory while the native polling console is open.
// Only opening the live tab starts its session, just like a direct /preview.html visit.
const proposal = document.getElementById('proposalWorkspace');
const live = document.getElementById('liveWorkspace');
const nav = document.querySelector('.lp-nav');
const home = new URL('./index.html', import.meta.url);
const app = new URL('./app.html', import.meta.url);
const embedded = window.parent !== window && window.frameElement?.id === 'liveWorkspace';
nav.innerHTML = `
  <a class="lp-home" href="${home}" target="_top" title="项目介绍" aria-label="LivePlan AI 项目介绍">
    <span class="lp-mark">LP</span><span class="lp-wordmark">LivePlan AI</span>
  </a>
  <div class="lp-tabs">
    <a href="${proposal ? '#plan' : app + '#plan'}" target="_top" ${proposal ? 'aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4"/></svg>
      全案提案
    </a>
    <a href="${proposal ? '#live' : '#'}" ${proposal ? '' : 'aria-current="page"'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>
      直播实时投流
    </a>
  </div>`;

if (embedded) {
  nav.querySelector('.lp-tabs a').href = new URL('#plan', window.parent.location.href);
}

if (live) {
  const planTitle = document.title;
  function switchWorkspace() {
    const streaming = location.hash === '#live';
    proposal.hidden = streaming;
    live.hidden = !streaming;
    document.title = streaming ? 'LivePlan AI · 千川实时调控台' : planTitle;
    if (streaming && !live.hasAttribute('src')) {
      // On static hosting this URL serves a read-only guide without issuing API calls.
      live.src = './preview.html';
    }
  }
  window.addEventListener('hashchange', switchWorkspace);
  switchWorkspace();
}
