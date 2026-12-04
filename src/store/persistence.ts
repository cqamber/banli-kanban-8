import type { StateStorage } from 'zustand/middleware';

const DB_NAME = 'banli-kanban-8';
const STORE_NAME = 'zustand';
const FALLBACK_PREFIX = 'banli-kanban-8:';

let databasePromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return databasePromise;
}

async function readIndexedDb(key: string): Promise<string | null> {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(key);
    request.onsuccess = () =>
      resolve(typeof request.result === 'string' ? request.result : null);
    request.onerror = () => resolve(null);
  });
}

async function writeIndexedDb(key: string, value: string | null): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  await new Promise<void>((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    if (value === null) store.delete(key);
    else store.put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

function hasLocalStorage(): boolean {
  return (
    typeof localStorage !== 'undefined' &&
    typeof localStorage.getItem === 'function' &&
    typeof localStorage.setItem === 'function' &&
    typeof localStorage.removeItem === 'function'
  );
}

export const hybridPersistStorage: StateStorage = {
  getItem: async (name) => {
    if (hasLocalStorage()) {
      try {
        const localValue = localStorage.getItem(`${FALLBACK_PREFIX}${name}`);
        if (localValue !== null) return localValue;
      } catch {
        // Fallback to IndexedDB when localStorage is restricted
      }
    }
    return readIndexedDb(name);
  },
  setItem: async (name, value) => {
    if (hasLocalStorage()) {
      try {
        localStorage.setItem(`${FALLBACK_PREFIX}${name}`, value);
      } catch {
        // Ignore quota or restricted storage errors
      }
    }
    await writeIndexedDb(name, value);
  },
  removeItem: async (name) => {
    if (hasLocalStorage()) {
      try {
        localStorage.removeItem(`${FALLBACK_PREFIX}${name}`);
      } catch {
        // Ignore restricted storage errors
      }
    }
    await writeIndexedDb(name, null);
  },
};
