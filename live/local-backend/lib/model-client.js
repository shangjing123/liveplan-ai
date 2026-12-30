const path = require("node:path");
const { readJson } = require("./local-files");

const SECRET_FILE = path.resolve(__dirname, "../data/secret.json");

function readSecrets() {
  return readJson(SECRET_FILE) || {};
}

function parseAnswer(name, content) {
  const text = String(content || "").trim();
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error(`${name} response is not JSON`);
    return JSON.parse(match[0]);
  }
}

async function post({ name, url, headers, body }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${name} HTTP ${response.status}`);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

// The panel consumes error objects, including for missing credentials and malformed replies.
async function requestModel(provider, payload, mode = "chat") {
  try {
    const apiKey = provider.key();
    if (!apiKey) throw new Error(`${provider.keyName} is missing`);
    const request = provider.request(payload, apiKey, mode);
    const response = await post({ name: provider.name, url: provider.url, ...request });
    const raw = await response.json();
    const parsed = parseAnswer(provider.name, provider.content(raw) || "{}");
    const result = mode === "decide"
      ? { decision: parsed.decision, reasoning: parsed.reasoning }
      : { reply: typeof parsed.reply === "string" ? parsed.reply : "" };
    return { ...result, actions: Array.isArray(parsed.actions) ? parsed.actions : [], raw };
  } catch (error) {
    return { error: error.message || String(error) };
  }
}

module.exports = { readSecrets, requestModel };
