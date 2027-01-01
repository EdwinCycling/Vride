// Inject before navigation with CDP Page.addScriptToEvaluateOnNewDocument.
// Reads only local boot timings and resource names. No network requests are made.
(() => {
  const trace = window.__VRIDE_FIRST_FRAME_TRACE = { stages: [], firstFrameAt: null, resources: [] };
  let boot;
  Object.defineProperty(window, '__ICSA_BOOT', {
    configurable: true,
    get: () => boot,
    set(state) {
      boot = state;
      let progress, firstFrame;
      Object.defineProperty(state, 'setProgress', {
        configurable: true, get: () => progress,
        set(fn) {
          progress = (...args) => {
            trace.stages.push({ at: performance.now(), stage: args[0], percent: args[1] });
            return fn.apply(state, args);
          };
        }
      });
      Object.defineProperty(state, 'firstFrameAt', {
        configurable: true, get: () => firstFrame ?? null,
        set(value) {
          firstFrame = value;
          if (value != null) {
            trace.firstFrameAt = value;
            trace.resources = performance.getEntriesByType('resource').map(e => ({
              path: new URL(e.name).pathname, start: Math.round(e.startTime), end: Math.round(e.responseEnd)
            }));
          }
        }
      });
    }
  });
})();
