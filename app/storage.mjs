const legacyKey = "lumi-v1";
const slot = "current";

// Keep the local log and its last sync baseline in the same transaction.
// A version stamp prevents stale tabs from silently overwriting one another.
export function transact(db, change) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    const store = tx.objectStore("state");
    const request = store.get(slot);
    let record, failure;
    request.onsuccess = () => {
      try {
        const previous = request.result;
        record = change(previous);
        if (record !== previous) store.put(record, slot);
      } catch (e) {
        failure = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(record);
    tx.onabort = () =>
      reject(failure || tx.error || Error("Local transaction cancelled"));
  });
}
export async function connectStore(run, legacy, notify = () => {}) {
  const record = await run(
    (old) =>
      old ?? {
        version: 0,
        data: JSON.parse(legacy.getItem(legacyKey) || '{"rows":[]}'),
      },
  );
  // Delete legacy data only after the migration transaction has committed.
  legacy.removeItem(legacyKey);
  let version = record.version;
  return {
    initial: record.data,
    async write(data) {
      const next = await run((old) => {
        if (old?.version !== version)
          throw Error("This log changed in another tab. Reload before saving.");
        return { version: version + 1, data };
      });
      version = next.version;
      notify(version);
    },
  };
}
export async function openStore() {
  if (!globalThis.indexedDB) {
    return {
      initial: JSON.parse(localStorage.getItem(legacyKey) || '{"rows":[]}'),
      write(data) {
        localStorage.setItem(legacyKey, JSON.stringify(data));
      },
    };
  }
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("lumi", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("state");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(Error("Close other Lumi tabs and reload."));
  });
  db.onversionchange = () => db.close();
  const channel =
    typeof BroadcastChannel === "function"
      ? new BroadcastChannel("lumi-log")
      : null;
  if (channel) channel.onmessage = () => location.reload();
  return connectStore(
    (change) => transact(db, change),
    localStorage,
    (version) => channel?.postMessage(version),
  );
}
