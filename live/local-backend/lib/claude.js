const { readSecrets, requestModel } = require("./model-client");

const claude = {
  name: "Claude",
  url: "https://api.anthropic.com/v1/messages",
  keyName: "ANTHROPIC_API_KEY",
  key() {
    if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
    const secrets = readSecrets();
    return secrets.anthropicApiKey || secrets.claudeApiKey || "";
  },
  request(payload, apiKey) {
    const model = payload.model || payload.config?.aiModel || "claude-sonnet-4-5";
    return {
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: {
        model: String(model).replace(/^anthropic[:/]/, ""),
        max_tokens: 1200,
        system: payload.systemPrompt,
        messages: [{ role: "user", content: JSON.stringify(payload.userPayload) }],
      },
    };
  },
  content: (raw) => raw.content?.map((item) => item.text || "").join("\n"),
};

module.exports = { chat: (payload) => requestModel(claude, payload) };
