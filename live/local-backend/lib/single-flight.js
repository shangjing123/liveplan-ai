// Intentionally synchronous: callers must get the exact same Promise until it settles.
function createSingleFlight() {
  let active;
  function release() {
    active = undefined;
  }
  return function runSingleFlight(runner) {
    return active ??= Promise.resolve().then(runner).finally(release);
  };
}

module.exports = { createSingleFlight };
