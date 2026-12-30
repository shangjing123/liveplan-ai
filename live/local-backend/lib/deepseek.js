const path = require("node:path");
const { readJson } = require("./local-files");
const { readSecrets, requestModel } = require("./model-client");

const PROJECT_CONFIG_FILE = path.resolve(__dirname, "../../config.json");

const deepseek = {
  name: "DeepSeek",
  url: "https://api.deepseek.com/v1/chat/completions",
  keyName: "DEEPSEEK_API_KEY",
  key() {
    if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY;
    const key = readJson(PROJECT_CONFIG_FILE)?.deepseek?.apiKey;
    if (typeof key === "string" && key.trim()) return key.trim();
    return readSecrets().deepseekApiKey || "";
  },
  request(payload, apiKey, mode) {
    const override = mode === "chat" && payload.model;
    return {
      headers: { authorization: `Bearer ${apiKey}` },
      body: {
        model: override || payload.config?.aiModel || "deepseek-v4-pro",
        messages: [
          { role: "system", content: payload.systemPrompt },
          { role: "user", content: JSON.stringify(payload.userPayload) },
        ],
        response_format: { type: "json_object" },
      },
    };
  },
  content: (raw) => raw.choices?.[0]?.message?.content,
};

module.exports = {
  decide: (payload) => requestModel(deepseek, payload, "decide"),
  chat: (payload) => requestModel(deepseek, payload),
};
