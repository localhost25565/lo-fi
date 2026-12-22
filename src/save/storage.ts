/**
 * The save on the device, in IndexedDB: one record holding the gzipped save.
 * Browser only (never in tests, which pass plain data through save/codec.ts).
 */

const DB_NAME = "lo-fi";
const STORE = "saves";
const KEY = "game";
/** Where a save the game couldn't read is kept, so starting again never destroys it. */
const ASIDE_KEY = "unreadable";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(request.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error ?? request.error);
        };
      }),
  );
}

/** The stored save's bytes, or null if there is none. */
export async function readSave(): Promise<Uint8Array | null> {
  const value = await run<unknown>("readonly", (store) => store.get(KEY));
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return null;
}

export function writeSave(bytes: Uint8Array): Promise<unknown> {
  return run("readwrite", (store) => store.put(bytes, KEY));
}

export function deleteSave(): Promise<unknown> {
  return run("readwrite", (store) => store.delete(KEY));
}

/** Keeps a save that couldn't be read (damaged, or from a newer game) apart from the game's own. */
export function keepAside(bytes: Uint8Array): Promise<unknown> {
  return run("readwrite", (store) => store.put(bytes, ASIDE_KEY));
}
