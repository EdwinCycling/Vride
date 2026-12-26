// Successful per-key operations do not change whether the account is ready.
export function cloudStatusAfterOperation(previous,operation){
  if(operation?.state==='saved'||operation?.state==='local-delete'){
    if(operation.state==='saved'&&previous?.state==='error'&&previous.key===operation.key)return {state:'ready'};
    return previous;
  }
  return operation;
}

export function createCloudStorageWatcher({
  keys,
  readValue,
  readRevision,
  isConflict,
  setConflict,
  writeValue,
  saveRevision,
  dispatch,
  subscribe,
  unsubscribe,
  delayMs = 700,
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  const allowed = new Set(keys);
  const pending = new Map();
  const inFlight = new Map();
  const dirty = new Set();
  const lastSavedValue = new Map();
  let stopped = false;

  const errorResult = (key, message, conflict = false) => ({ key, ok: false, message, conflict });
  const saveKey = async key => {
    if (isConflict(key)) return errorResult(key, 'Resolve the local and cloud conflict first.', true);

    const active = inFlight.get(key);
    if (active) {
      const result = await active.promise;
      return readValue(key) === active.value ? result : saveKey(key);
    }

    const value = readValue(key);
    if (value === null) {
      dirty.delete(key);
      dispatch({ state: 'local-delete', key });
      return { key, ok: true, retainedCloud: true };
    }
    if (lastSavedValue.get(key) === value) {
      dirty.delete(key);
      return { key, ok: true, unchanged: true };
    }

    const expectedRevision = readRevision(key);
    if (expectedRevision === undefined) {
      const message = `Cloud version for ${key} is unknown; local changes were kept.`;
      dispatch({ state: 'error', key, message });
      return errorResult(key, message);
    }

    const job = { value, promise: null };
    job.promise = Promise.resolve()
      .then(() => writeValue(key, value, expectedRevision))
      .then(revision => {
        saveRevision(key, revision);
        lastSavedValue.set(key, value);
        if (readValue(key) === value) dirty.delete(key);
        dispatch({ state: 'saved', key });
        return { key, ok: true };
      })
      .catch(error => {
        const conflict = error?.code === 'vride/cloud-conflict';
        if (conflict) setConflict(key);
        const message = error?.message || 'Cloud save failed.';
        dispatch({ state: conflict ? 'conflict' : 'error', key, message });
        return errorResult(key, message, conflict);
      })
      .finally(() => {
        if (inFlight.get(key) === job) inFlight.delete(key);
      });
    inFlight.set(key, job);
    const result = await job.promise;
    return readValue(key) === value ? result : saveKey(key);
  };

  const listener = event => {
    const key = event.detail?.key;
    if (stopped || !allowed.has(key) || isConflict(key)) return;
    dirty.add(key);
    const current = pending.get(key);
    if (current) cancel(current);
    pending.set(key, schedule(() => {
      pending.delete(key);
      void saveKey(key);
    }, delayMs));
  };
  subscribe(listener);

  const flush = async (requestedKeys = null) => {
    const requested = requestedKeys === null ? null : new Set(requestedKeys.filter(key => allowed.has(key)));
    const results = new Map();
    const failed = new Set();
    const rounds = requested ? 1 : 10;

    for (let round = 0; round < rounds; round++) {
      const candidates = requested || new Set([...dirty, ...pending.keys(), ...inFlight.keys()].filter(key => !failed.has(key)));
      if (!candidates.size) break;

      const jobs = [];
      for (const key of candidates) {
        const timeout = pending.get(key);
        if (timeout !== undefined) cancel(timeout);
        pending.delete(key);
        if (isConflict(key)) {
          results.set(key, errorResult(key, 'Resolve the local and cloud conflict first.', true));
          continue;
        }
        if (!dirty.has(key) && !inFlight.has(key)) continue;
        jobs.push(saveKey(key).then(result => {
          results.set(key, result);
          if (!result.ok) {
            failed.add(key);
            const retryTimeout = pending.get(key);
            if (retryTimeout !== undefined) cancel(retryTimeout);
            pending.delete(key);
          }
        }));
      }
      await Promise.all(jobs);
      if (requested) break;
      if ([...dirty, ...pending.keys(), ...inFlight.keys()].every(key => failed.has(key))) break;
    }

    if (!requested && (dirty.size || pending.size || inFlight.size)) {
      for (const key of new Set([...dirty, ...pending.keys(), ...inFlight.keys()])) {
        results.set(key, errorResult(key, 'Settings kept changing during account sync. Try again.'));
      }
    }

    const values = [...results.values()];
    const errors = values.filter(result => !result.ok);
    return {
      ok: errors.length === 0,
      saved: values.filter(result => result.ok && !result.unchanged && !result.retainedCloud).map(result => result.key),
      errors,
    };
  };

  const stop = async () => {
    if (!stopped) {
      stopped = true;
      unsubscribe(listener);
    }
    return flush();
  };

  return { flush, stop };
}
