export function planStartupSync({ initialValue, currentValue, valueBeforeCloudRead, cloudEntry }) {
  if (currentValue !== valueBeforeCloudRead || currentValue !== initialValue) return { action: 'conflict' };
  if (cloudEntry === null) {
    return initialValue === null
      ? { action: 'none', expectedRevision: null }
      : { action: 'upload', value: initialValue, expectedRevision: null };
  }
  if (initialValue === null && currentValue === null) {
    return { action: 'hydrate', value: cloudEntry.value, expectedRevision: cloudEntry.revision };
  }
  if (initialValue !== cloudEntry.value) return { action: 'conflict' };
  return { action: 'none', expectedRevision: cloudEntry.revision };
}

export function nextRevision(actualRevision, expectedRevision) {
  if (actualRevision !== expectedRevision) {
    const error = new Error('Cloud data changed on another device.');
    error.code = 'vride/cloud-conflict';
    throw error;
  }
  return (actualRevision || 0) + 1;
}
