/** Track a native ride upload without submitting it twice while Strava processes it. */
export function createRideStravaUploads({
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)), onChange = () => {},
  readConfirmed = () => null, writeConfirmed = () => {}
} = {}) {
  const states = new Map(), pending = new Map();
  const keyOf = (owner, id) => JSON.stringify([owner || '', id || '']);
  const get = (owner, id) => {
    const state = states.get(keyOf(owner, id));
    if (state) return { ...state };
    let confirmed = null;
    try { if (owner && id) confirmed = readConfirmed(owner, id); } catch {}
    return /^\d+$/.test(String(confirmed || '')) ? { status:'uploaded', activityId:String(confirmed) } : { status:'idle' };
  };
  const put = (key, owner, id, value) => {
    states.set(key, value);
    if (value.status === 'uploaded') { try { writeConfirmed(owner, id, value.activityId); } catch {} }
    onChange({ owner, id, ...value });
    return value;
  };
  function classify(result) {
    if (result?.activityId) return { status:'uploaded', activityId:String(result.activityId) };
    if (result?.status === 'unknown') return { status:'unknown', error:result.error || '' };
    if (result?.error) return { status:'error', error:String(result.error) };
    if (result?.uploadId || result?.status === 'submitting') return { status:'processing' };
    return { status:'unknown', error:'Upload status could not be confirmed.' };
  }
  function run({ owner, id, submit, check }) {
    if (!id) return Promise.resolve({ status:'error', error:'Missing ride ID.' });
    const key = keyOf(owner, id);
    if (pending.has(key)) return pending.get(key);
    const previous = get(owner, id);
    if (previous.status === 'uploaded') return Promise.resolve(previous);
    if (!owner) return Promise.resolve(put(key, owner, id, { status:'error', error:'Sign in to sync with Strava.' }));
    const shouldCheck = ['processing', 'unknown'].includes(previous.status);
    const task = Promise.resolve().then(async () => {
      try {
        put(key, owner, id, { status:shouldCheck ? 'processing' : 'uploading' });
        let result = classify(await (shouldCheck ? check() : submit()));
        put(key, owner, id, result);
        for (let attempt = 0; result.status === 'processing' && attempt < 10; attempt++) {
          await wait(2000);
          result = classify(await check());
          put(key, owner, id, result);
        }
        return result;
      } catch (error) {
        // A failed status check must never trigger a fresh upload on the next click.
        const current = get(owner, id);
        return put(key, owner, id, {
          status: shouldCheck || current.status === 'processing' ? 'unknown' : 'error',
          error: String(error?.message || error || 'Upload failed.')
        });
      }
    }).finally(() => {
      pending.delete(key);
      onChange({ owner, id, ...get(owner, id) });
    });
    pending.set(key, task);
    return task;
  }
  return Object.freeze({ get, run, isBusy:(owner, id) => pending.has(keyOf(owner, id)) });
}
