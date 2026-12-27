/** What the app keeps on this device: saved server answers, and entries still waiting to be sent. */
export type StoreName = "answers" | "waiting";

const DB_NAME = "anvil-offline";
const memory: Record<StoreName, Map<string, unknown>> = { answers: new Map(), waiting: new Map() };
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("answers");
      req.result.createObjectStore("waiting");
    };
    req.onsuccess = () => {
      req.result.onclose = () => (opening = null);
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("Could not save on this device"));
  });
}

const hasDb = () => typeof indexedDB !== "undefined";
const startingWith = (prefix: string) => IDBKeyRange.bound(prefix, `${prefix}\uffff`);

export async function put(store: StoreName, key: string, value: unknown): Promise<void> {
  if (!hasDb()) return void memory[store].set(key, structuredClone(value));
  await run(store, "readwrite", (s) => s.put(value, key));
}

export async function get<T>(store: StoreName, key: string): Promise<T | undefined> {
  if (!hasDb()) return structuredClone(memory[store].get(key)) as T | undefined;
  return run<T>(store, "readonly", (s) => s.get(key));
}

export async function remove(store: StoreName, key: string): Promise<void> {
  if (!hasDb()) return void memory[store].delete(key);
  await run(store, "readwrite", (s) => void s.delete(key));
}

export async function list<T>(store: StoreName, prefix: string): Promise<T[]> {
  if (!hasDb()) {
    return [...memory[store]].filter(([k]) => k.startsWith(prefix)).map(([, v]) => structuredClone(v) as T);
  }
  return run<T[]>(store, "readonly", (s) => s.getAll(startingWith(prefix)));
}

export async function removeAll(store: StoreName, prefix: string): Promise<void> {
  if (!hasDb()) {
    for (const k of [...memory[store].keys()]) if (k.startsWith(prefix)) memory[store].delete(k);
    return;
  }
  await run(store, "readwrite", (s) => void s.delete(startingWith(prefix)));
}
