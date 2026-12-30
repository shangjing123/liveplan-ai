function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function randomDelay(base = 500) {
  await sleep(base + Math.floor(Math.random() * 260));
}

// Keep synchronous DOM probes separate from probes that return a Promise.
async function evaluate(client, expression, awaitPromise = false) {
  const params = { expression, returnByValue: true };
  if (awaitPromise) params.awaitPromise = true;
  const response = await client.send("Runtime.evaluate", params);
  return response.result?.value || null;
}

function evaluateAsync(client, expression) {
  return evaluate(client, expression, true);
}

module.exports = {
  sleep,
  randomDelay,
  evaluate,
  evaluateAsync,
};
