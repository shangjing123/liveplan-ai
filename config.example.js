/**
 * LivePlan AI 大模型 API Key 配置模板（可选）
 *
 * 推荐方式：直接打开在线工作台（app.html），点击右上角「配置 API Key」按钮填写；
 * 提案 API Key 暂存于当前标签页的 sessionStorage。使用模型润色时，浏览器会将密钥和请求内容发送到所选接口。
 *
 * 这里仅说明字段格式。请在工作台中填写接口地址、模型和密钥，勿将真实密钥提交到 Git。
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
