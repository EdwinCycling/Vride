/** Share one in-flight request between the detail chart and places panel.
 * The response is never persisted or retained after the request settles. */
export function createSelectedStravaDetails({getOwner, fetchDetails}) {
  const pending = new Map();
  function get(id, owner, signal, mode = 'full') {
    if (!owner || getOwner() !== owner || !/^[1-9]\d{0,29}$/.test(id) || signal?.aborted || !['full','places','measurements'].includes(mode))
      return Promise.reject(Error('Strava account or request unavailable'));
    const key = owner + ':' + id + ':' + mode;
    let task = pending.get(key);
    if (!task) {
      task = {controller:new AbortController(), subscribers:new Set()};
      pending.set(key, task);
      const current = task;
      current.promise = Promise.resolve().then(() => fetchDetails(id, owner, current.controller.signal, mode));
      void current.promise.then(() => {
        if (pending.get(key) === current) pending.delete(key);
      }, () => {
        if (pending.get(key) === current) pending.delete(key);
      });
    }
    return new Promise((resolve, reject) => {
      const subscriber = {};
      task.subscribers.add(subscriber);
      const cleanup = () => {
        signal?.removeEventListener('abort', abort);
        task.subscribers.delete(subscriber);
      };
      const abort = () => {
        cleanup(); reject(Error('Strava request stopped'));
        if (!task.subscribers.size && pending.get(key) === task) {
          pending.delete(key); task.controller.abort();
        }
      };
      subscriber.cancel = abort;
      signal?.addEventListener('abort', abort, {once:true});
      task.promise.then(value => {
        if (!task.subscribers.has(subscriber)) return;
        cleanup();
        if (getOwner() !== owner || signal?.aborted) reject(Error('Strava account changed'));
        else resolve(value);
      }, error => {
        if (!task.subscribers.has(subscriber)) return;
        cleanup(); reject(error);
      });
    });
  }
  function reset() {
    for (const task of [...pending.values()]) {
      for (const subscriber of [...task.subscribers]) subscriber.cancel();
      task.controller.abort();
    }
    pending.clear();
  }
  return {get, reset};
}
