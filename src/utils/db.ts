import type {
  BookRecord,
  BookWithBinary,
  BookmarkItem,
  SummaryNote,
} from "../types";

const DB_NAME = "lembar_kindle_library_v1";
const DB_VERSION = 1;
const STORE_BOOKS = "books";
const STORE_BOOKMARKS = "bookmarks";
const STORE_SUMMARIES = "summaries";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) {
        const bmStore = db.createObjectStore(STORE_BOOKMARKS, { keyPath: "id" });
        bmStore.createIndex("bookId", "bookId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SUMMARIES)) {
        const sumStore = db.createObjectStore(STORE_SUMMARIES, {
          keyPath: "id",
        });
        sumStore.createIndex("bookId", "bookId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Gagal membuka penyimpanan lokal."));
  });
}

export async function getAllBooksMeta(): Promise<BookRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, "readonly");
    const store = tx.objectStore(STORE_BOOKS);
    const req = store.getAll();
    req.onsuccess = () => {
      const rows = (req.result as BookWithBinary[]) || [];
      const metas: BookRecord[] = rows.map(({ pdfBytes: _omit, ...meta }) => meta);
      metas.sort((a, b) => b.lastReadAt - a.lastReadAt || b.addedAt - a.addedAt);
      resolve(metas);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getBookBinary(id: string): Promise<ArrayBuffer | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, "readonly");
    const store = tx.objectStore(STORE_BOOKS);
    const req = store.get(id);
    req.onsuccess = () => {
      const record = req.result as BookWithBinary | undefined;
      resolve(record?.pdfBytes ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveBook(book: BookWithBinary): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, "readwrite");
    tx.objectStore(STORE_BOOKS).put(book);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateBookMeta(
  id: string,
  patch: Partial<BookRecord>
): Promise<BookRecord | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKS, "readwrite");
    const store = tx.objectStore(STORE_BOOKS);
    const getReq = store.get(id);

    getReq.onsuccess = () => {
      const existing = getReq.result as BookWithBinary | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated: BookWithBinary = { ...existing, ...patch };
      store.put(updated);
      const { pdfBytes: _omit, ...meta } = updated;
      tx.oncomplete = () => resolve(meta);
    };

    getReq.onerror = () => reject(getReq.error);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBookAndRelated(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [STORE_BOOKS, STORE_BOOKMARKS, STORE_SUMMARIES],
      "readwrite"
    );
    tx.objectStore(STORE_BOOKS).delete(id);

    const bmIndex = tx.objectStore(STORE_BOOKMARKS).index("bookId");
    const bmCursor = bmIndex.openCursor(IDBKeyRange.only(id));
    bmCursor.onsuccess = () => {
      const cursor = bmCursor.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    const sumIndex = tx.objectStore(STORE_SUMMARIES).index("bookId");
    const sumCursor = sumIndex.openCursor(IDBKeyRange.only(id));
    sumCursor.onsuccess = () => {
      const cursor = sumCursor.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllBookmarks(): Promise<BookmarkItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKMARKS, "readonly");
    const req = tx.objectStore(STORE_BOOKMARKS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as BookmarkItem[]) || [];
      rows.sort((a, b) => a.page - b.page || b.createdAt - a.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveBookmark(bookmark: BookmarkItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKMARKS, "readwrite");
    tx.objectStore(STORE_BOOKMARKS).put(bookmark);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_BOOKMARKS, "readwrite");
    tx.objectStore(STORE_BOOKMARKS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllSummaries(): Promise<SummaryNote[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SUMMARIES, "readonly");
    const req = tx.objectStore(STORE_SUMMARIES).getAll();
    req.onsuccess = () => {
      const rows = (req.result as SummaryNote[]) || [];
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSummary(summary: SummaryNote): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SUMMARIES, "readwrite");
    tx.objectStore(STORE_SUMMARIES).put(summary);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteSummary(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SUMMARIES, "readwrite");
    tx.objectStore(STORE_SUMMARIES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
