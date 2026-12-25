/** A short-lived worker, shared by the current analysis workspace only. */
export function createStravaStationWeather({WorkerClass = globalThis.Worker} = {}) {
  let worker = null, nextId = 0;
  const pending = new Map();
  function reset() {
    worker?.terminate();
    worker = null;
    for (const p of pending.values()) { p.cleanup(); p.reject(Error('Weather request stopped')); }
    pending.clear();
  }
  function ensureWorker() {
    if (worker) return worker;
    if (typeof WorkerClass !== 'function') throw Error('Weather worker unavailable');
    const w = new WorkerClass(new URL('./strava-station-weather-worker.mjs?v=1', import.meta.url), {type:'module'});
    w.onmessage = ({data}) => {
      const p = pending.get(data?.id);
      if (!p) return;
      pending.delete(data.id); p.cleanup();
      if (data.error || !data.result) p.reject(Error('Public station observations unavailable'));
      else p.resolve(data.result);
    };
    w.onerror = () => reset();
    worker = w;
    return w;
  }
  function request(locations, {signal} = {}) {
    if (signal?.aborted) return Promise.reject(Error('Weather request stopped'));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const abort = () => {
        const p = pending.get(id);
        if (!p) return;
        pending.delete(id); p.cleanup(); reject(Error('Weather request stopped'));
      };
      const cleanup = () => signal?.removeEventListener('abort', abort);
      try {
        const w = ensureWorker();
        pending.set(id, {resolve, reject, cleanup});
        signal?.addEventListener('abort', abort, {once:true});
        w.postMessage({id, locations});
      } catch (error) {
        pending.delete(id); cleanup(); reject(error);
      }
    });
  }
  return {request, reset};
}
