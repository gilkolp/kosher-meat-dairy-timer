const DB_NAME = 'travel-app-db';
const DB_VERSION = 2;
const STORES = ['trips', 'stops', 'members', 'journal', 'documents', 'packing', 'expenses', 'favorites'];

let dbPromise = null;
let writeListener = null;
let suppressNotifications = false;

export function setWriteListener(fn) {
  writeListener = fn;
}

export function setSuppressWriteNotifications(flag) {
  suppressNotifications = Boolean(flag);
}

function notifyWrite(store, op) {
  if (!suppressNotifications && typeof writeListener === 'function') {
    writeListener({ store, op });
  }
}

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('trips')) {
        db.createObjectStore('trips', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('stops')) {
        const s = db.createObjectStore('stops', { keyPath: 'id', autoIncrement: true });
        s.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains('members')) {
        db.createObjectStore('members', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('journal')) {
        const j = db.createObjectStore('journal', { keyPath: 'id', autoIncrement: true });
        j.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains('documents')) {
        const d = db.createObjectStore('documents', { keyPath: 'id', autoIncrement: true });
        d.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains('packing')) {
        const p = db.createObjectStore('packing', { keyPath: 'id', autoIncrement: true });
        p.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains('expenses')) {
        const ex = db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
        ex.createIndex('tripId', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains('favorites')) {
        const fv = db.createObjectStore('favorites', { keyPath: 'id', autoIncrement: true });
        fv.createIndex('tripId', 'tripId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function runTx(storeName, mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export const db = {
  STORES,
  async add(store, item) {
    const id = await runTx(store, 'readwrite', (s) => s.add(item));
    notifyWrite(store, 'add');
    return id;
  },
  async put(store, item) {
    const id = await runTx(store, 'readwrite', (s) => s.put(item));
    notifyWrite(store, 'put');
    return id;
  },
  get(store, id) {
    return runTx(store, 'readonly', (s) => s.get(id));
  },
  getAll(store) {
    return runTx(store, 'readonly', (s) => s.getAll());
  },
  async remove(store, id) {
    const res = await runTx(store, 'readwrite', (s) => s.delete(id));
    notifyWrite(store, 'remove');
    return res;
  },
  async clear(store) {
    const res = await runTx(store, 'readwrite', (s) => s.clear());
    notifyWrite(store, 'clear');
    return res;
  },
  async bulkPut(store, items) {
    const database = await openDB();
    await new Promise((resolve, reject) => {
      const tx = database.transaction(store, 'readwrite');
      const s = tx.objectStore(store);
      items.forEach((item) => s.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    notifyWrite(store, 'bulkPut');
  },
  byIndex(store, indexName, value) {
    return runTx(store, 'readonly', (s) => s.index(indexName).getAll(value));
  }
};
