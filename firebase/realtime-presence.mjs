const MAX_ROUTE_LENGTH = 150;
const MAX_METERS = 1_000_000;
const MAX_WORLD_VALUE = 1_000_000;
const USER_ID = /^[A-Za-z0-9_-]{1,128}$/;

const finiteBetween = (value, min, max) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

/** Return the small, public RTDB record for a currently active ride. */
export function buildPresenceRecord(uid, state) {
  if (!USER_ID.test(uid || '') || !state || state.active !== true ||
      typeof state.route !== 'string' || !state.route.length || state.route.length > MAX_ROUTE_LENGTH ||
      !finiteBetween(state.position, 0, MAX_METERS) ||
      !finiteBetween(state.length, Number.MIN_VALUE, MAX_METERS) ||
      typeof state.loop !== 'boolean') return null;

  const record = {
    route: state.route,
    position: Math.min(state.length, state.position),
    length: state.length,
    loop: state.loop,
  };

  if (state.route === 'world') {
    if (typeof state.road !== 'string' || !state.road.length || state.road.length > MAX_ROUTE_LENGTH ||
        !['x', 'y', 'z', 'heading'].every(key => finiteBetween(state[key], -MAX_WORLD_VALUE, MAX_WORLD_VALUE))) return null;
    record.road = state.road;
    record.x = state.x;
    record.y = state.y;
    record.z = state.z;
    record.heading = state.heading;
  }
  return record;
}

function projectPresenceSessions(uid, sessions) {
  if (!USER_ID.test(uid || '') || !sessions || typeof sessions !== 'object' || Array.isArray(sessions)) return [];
  return Object.entries(sessions).flatMap(([sessionId, record]) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return [];
    const safe = buildPresenceRecord(uid, { active: true, ...record });
    if (!safe) return [];
    return [{ id: `${uid}:${sessionId}`, name: `Rider ${uid.slice(0, 6)}`, ...safe }];
  });
}

/** Convert a snapshot into the rider shape already consumed by ride.html. */
export function projectPresenceSnapshot(value, ownUid) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([uid, sessions]) =>
    uid === ownUid ? [] : projectPresenceSessions(uid, sessions));
}

/**
 * Firebase RTDB presence transport. Call start after Firebase Auth has settled.
 * databaseSdk is the modular Firebase Database API imported by the app's shared
 * Firebase module: { ref, onValue, onChildAdded, onChildChanged, onChildRemoved,
 * onDisconnect, set, remove }.
 */
export function createRealtimePresence({ database, auth, databaseSdk }) {
  if (!database || !auth || !databaseSdk) throw new TypeError('Firebase database, auth and database SDK are required.');
  const { ref, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, set, remove } = databaseSdk;
  if (![ref, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, set, remove].every(fn => typeof fn === 'function')) {
    throw new TypeError('databaseSdk must provide ref, value/child listeners, onDisconnect, set and remove.');
  }

  let stopCurrent = null;
  return {
    start({ getRideState = () => globalThis.window?.vrideRideState,
      isSharingEnabled = () => false, onRiders = () => {}, onConnection = () => {}, onError = () => {} } = {}) {
      this.stop();
      const uid = auth.currentUser?.uid;
      if (!USER_ID.test(uid || '')) throw new Error('Sign in to Firebase before starting multiplayer.');

      const ridersRef = ref(database, 'presence');
      const sessionId = globalThis.crypto?.randomUUID?.().replaceAll('-', '')
        || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
      const ownRef = ref(database, `presence/${uid}/${sessionId}`);
      const connectedRef = ref(database, '.info/connected');
      let stopped = false;
      let disconnectArmed = false;
      let disconnectRef = null;
      let realtimeConnected = false;
      let rosterUnsubscribe = null;
      let rosterGeneration = 0;
      let hasPublishedRecord = false;
      let lastPublishedRecord = null;
      let publishChain = Promise.resolve();
      const sameRecord = (left, right) => left && right &&
        Object.keys(left).length === Object.keys(right).length &&
        Object.keys(left).every(key => left[key] === right[key]);
      const publish = () => {
        if (!disconnectArmed || stopped) return;
        const record = isSharingEnabled() ? buildPresenceRecord(uid, getRideState()) : null;
        publishChain = publishChain.catch(() => {}).then(async () => {
          if (stopped || !disconnectArmed) return;
          if (!record) {
            if (!hasPublishedRecord) return;
            await remove(ownRef);
            hasPublishedRecord = false;
            lastPublishedRecord = null;
            return;
          }
          if (hasPublishedRecord && sameRecord(record, lastPublishedRecord)) return;
          await set(ownRef, record);
          hasPublishedRecord = true;
          lastPublishedRecord = record;
        });
        publishChain.catch(error => onError(error));
      };
      const riders = new Map();
      const replaceRiderSessions = (riderUid, sessions) => {
        if (typeof riderUid !== 'string') return;
        const prefix = `${riderUid}:`;
        for (const riderId of riders.keys()) if (riderId.startsWith(prefix)) riders.delete(riderId);
        if (riderUid !== uid) {
          for (const rider of projectPresenceSessions(riderUid, sessions)) riders.set(rider.id, rider);
        }
        onRiders([...riders.values()]);
      };
      const requestRiderSnapshot = () => {
        rosterUnsubscribe?.();
        rosterUnsubscribe = null;
        const generation = ++rosterGeneration;
        let delivered = false;
        let unsubscribe = () => {};
        const receiveSnapshot = snapshot => {
          if (delivered || stopped || !realtimeConnected || generation !== rosterGeneration) return;
          delivered = true;
          riders.clear();
          for (const rider of projectPresenceSnapshot(snapshot.val(), uid)) riders.set(rider.id, rider);
          onRiders([...riders.values()]);
          unsubscribe();
          if (rosterUnsubscribe === unsubscribe) rosterUnsubscribe = null;
        };
        unsubscribe = onValue(ridersRef, receiveSnapshot, error => {
          if (!stopped && generation === rosterGeneration) onError(error);
        });
        rosterUnsubscribe = unsubscribe;
        if (delivered) {
          unsubscribe();
          if (rosterUnsubscribe === unsubscribe) rosterUnsubscribe = null;
        }
      };
      const unsubscribeRiders = [
        onChildAdded(ridersRef, snapshot => replaceRiderSessions(snapshot.key, snapshot.val())),
        onChildChanged(ridersRef, snapshot => replaceRiderSessions(snapshot.key, snapshot.val())),
        onChildRemoved(ridersRef, snapshot => replaceRiderSessions(snapshot.key, null)),
      ];
      const unsubscribeConnection = onValue(connectedRef, snapshot => {
        if (stopped) return;
        realtimeConnected = snapshot.val() === true;
        onConnection(realtimeConnected);
        if (!realtimeConnected) {
          rosterGeneration++;
          rosterUnsubscribe?.();
          rosterUnsubscribe = null;
          disconnectArmed = false;
          hasPublishedRecord = false;
          lastPublishedRecord = null;
          riders.clear();
          onRiders([]);
          return;
        }
        requestRiderSnapshot();
        publishChain = publishChain.catch(() => {}).then(async () => {
          if (stopped) return;
          disconnectRef = onDisconnect(ownRef);
          await disconnectRef.remove();
          if (stopped) return;
          disconnectArmed = true;
          publish();
        });
        publishChain.catch(error => onError(error));
      }, error => {
        if (stopped) return;
        realtimeConnected = false;
        onConnection(false);
        onError(error);
      });
      const timer = setInterval(publish, 5000);

      const stopThis = () => {
        if (stopped) return;
        stopped = true;
        realtimeConnected = false;
        rosterGeneration++;
        rosterUnsubscribe?.();
        rosterUnsubscribe = null;
        disconnectArmed = false;
        clearInterval(timer);
        for (const unsubscribe of unsubscribeRiders) unsubscribe();
        unsubscribeConnection();
        publishChain = publishChain.catch(() => {}).then(async () => {
          if (disconnectRef) await disconnectRef.cancel();
          await remove(ownRef);
        });
        publishChain.catch(error => onError(error));
      };
      stopCurrent = stopThis;
      return () => {
        stopThis();
        if (stopCurrent === stopThis) stopCurrent = null;
      };
    },
    stop() {
      if (stopCurrent) stopCurrent();
      stopCurrent = null;
    },
  };
}
