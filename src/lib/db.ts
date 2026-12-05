import type { NoteRecord } from '../types/note';

const DB_NAME = 'lethe-notes-db';
const DB_VERSION = 1;
const STORE_NAME = 'notes';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('无法打开本地忘川存储'));
    };
  });

  return dbPromise;
}

/**
 * Resets cached database handle (primarily for isolated test suites).
 */
export async function resetDbConnection(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // Ignore close errors during reset
    }
    dbPromise = null;
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `lethe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getAllNotes(): Promise<NoteRecord[]> {
  const db = await openDatabase();
  return new Promise<NoteRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const records = (request.result as NoteRecord[]).slice().sort((a, b) => b.createdAt - a.createdAt);
      resolve(records);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('读取笔记失败'));
    };
  });
}

export async function getNoteById(id: string): Promise<NoteRecord | undefined> {
  const db = await openDatabase();
  return new Promise<NoteRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);

    request.onsuccess = () => {
      resolve(request.result as NoteRecord | undefined);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('读取单篇笔记失败'));
    };
  });
}

export async function createNote(content: string, createdAt = Date.now()): Promise<NoteRecord> {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('空白文字无需沉入');
  }

  const record: NoteRecord = {
    id: generateId(),
    content: trimmed,
    createdAt,
    stage: 1,
    viewCount: 0,
    seed: Math.random(),
  };

  await putNote(record);
  return record;
}

export async function putNote(note: NoteRecord): Promise<NoteRecord> {
  const db = await openDatabase();
  return new Promise<NoteRecord>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(note);

    tx.oncomplete = () => resolve(note);
    tx.onerror = () => reject(tx.error ?? new Error('写入本地笔记失败'));
    tx.onabort = () => reject(tx.error ?? new Error('写入事务被中止'));
  });
}

export async function incrementViewCount(id: string): Promise<NoteRecord | undefined> {
  const db = await openDatabase();
  return new Promise<NoteRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);

    let updated: NoteRecord | undefined;

    getReq.onsuccess = () => {
      const current = getReq.result as NoteRecord | undefined;
      if (!current) {
        return;
      }
      updated = {
        ...current,
        viewCount: current.viewCount + 1,
      };
      store.put(updated);
    };

    getReq.onerror = () => {
      reject(getReq.error ?? new Error('更新查看次数失败'));
    };

    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error ?? new Error('更新查看次数事务失败'));
  });
}
