/**
 * LivePlan AI 大模型 API Key 配置模板（可选）
 *
 * 推荐方式：直接打开在线工作台（app.html），点击右上角「配置 API Key」按钮填写；
 * API Key 仅保存在当前浏览器标签页的 sessionStorage 中，关闭标签页自动清除，绝不上传至任何第三方服务器。
 *
 * 本地开发如需预置默认接口地址，可复制本文件为 config.local.js（已加入 .gitignore，不会误提交真实 Key）。
 */
export const DEFAULT_LLM_CONFIG = {
  // 支持任意 OpenAI 兼容接口：
  // - DeepSeek: https://api.deepseek.com/v1 (model: deepseek-chat)
  // - 火山引擎豆包方舟: https://ark.cn-beijing.volces.com/api/v3 (model: ep-2025xxxx-xxxxx)
  // - OpenAI: https://api.openai.com/v1 (model: gpt-4o-mini)
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '' // 请在前端弹窗中填写，切勿将真实 Key 硬编码提交到公开仓库
};
