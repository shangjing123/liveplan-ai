// Minimal route for collectors without an existing plan tab. State recovery uses lib/qianchuan-url.
function buildTaskCenterUrl(accountId) {
  const detail = encodeURIComponent(JSON.stringify({ tb: "uni_task_center" }));
  return `https://qianchuan.jinritemai.com/uni-prom/detail?aavid=${encodeURIComponent(accountId)}&uniDetail=%7B%7D#uniDetail=${detail}`;
}

module.exports = {
  buildTaskCenterUrl,
};
