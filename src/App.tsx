import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import type {
  AppTab,
  BookRecord,
  BookWithBinary,
  BookmarkItem,
  SummaryNote,
} from "./types";
import {
  deleteBookAndRelated,
  deleteBookmark,
  deleteSummary,
  getAllBookmarks,
  getAllBooksMeta,
  getAllSummaries,
  getBookBinary,
  saveBook,
  saveBookmark,
  saveSummary,
  updateBookMeta,
} from "./utils/db";
import {
  createSamplePdfBytes,
  destroyPdfDocument,
  extractPdfMetadata,
  loadPdfDocument,
  renderCoverDataUrl,
} from "./utils/pdfHelper";
import { TopBar } from "./components/TopBar";
import { LibraryView } from "./components/LibraryView";
import { JilidView } from "./components/JilidView";
import { SummariesHubView } from "./components/SummariesHubView";
import { ReaderView } from "./components/ReaderView";
import { UploadBookModal } from "./components/UploadBookModal";
import { JilidModal } from "./components/JilidModal";

const PROGRESS_BACKUP_KEY = "lembar_auto_progress_v1";
const SAMPLE_SEEDED_KEY = "lembar_sample_seeded_v1";

function saveProgressBackup(
  book: Pick<BookRecord, "id" | "fileName" | "fileSize">,
  page: number
) {
  try {
    const raw = localStorage.getItem(PROGRESS_BACKUP_KEY);
    const map: Record<string, { page: number; updatedAt: number }> = raw
      ? JSON.parse(raw)
      : {};
    const fileSig = `${book.fileName}::${book.fileSize}`;
    const entry = { page, updatedAt: Date.now() };
    map[book.id] = entry;
    map[fileSig] = entry;
    localStorage.setItem(PROGRESS_BACKUP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getSavedProgressByFile(
  fileName: string,
  fileSize: number
): number | null {
  try {
    const raw = localStorage.getItem(PROGRESS_BACKUP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { page?: number }>;
    const entry = map[`${fileName}::${fileSize}`];
    return typeof entry?.page === "number" && entry.page >= 1
      ? entry.page
      : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [summaries, setSummaries] = useState<SummaryNote[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);

  const [activeTab, setActiveTab] = useState<AppTab>("library");
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeBookBytes, setActiveBookBytes] = useState<ArrayBuffer | null>(
    null
  );
  const [isOpeningBook, setIsOpeningBook] = useState(false);

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [editingJilidBook, setEditingJilidBook] = useState<BookRecord | null>(
    null
  );

  // Track latest page write per book to avoid out-of-order IndexedDB updates
  const writeTimerRef = useRef<number | null>(null);

  // Initialize IndexedDB & seed sample book once on first visit
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        let [loadedBooks, loadedBookmarks, loadedSummaries] = await Promise.all([
          getAllBooksMeta(),
          getAllBookmarks(),
          getAllSummaries(),
        ]);

        const alreadySeeded = localStorage.getItem(SAMPLE_SEEDED_KEY) === "1";
        if (loadedBooks.length === 0 && !alreadySeeded) {
          const sampleBytes = createSamplePdfBytes();
          const pdfDoc = await loadPdfDocument(sampleBytes);
          const meta = await extractPdfMetadata(
            pdfDoc,
            "Seni Membaca Mendalam.pdf"
          );
          const cover = await renderCoverDataUrl(pdfDoc, 380);
          await destroyPdfDocument(pdfDoc);

          const now = Date.now();
          const sampleBook: BookWithBinary = {
            id: "sample-seni-membaca-1",
            title: "Seni Membaca Mendalam & Mengikat Makna",
            author: "Pustaka Lembar",
            jilid: "Jilid I",
            seriesName: "Panduan Membaca",
            totalPages: meta.totalPages,
            currentPage: 2,
            lastReadAt: now,
            addedAt: now,
            fileSize: sampleBytes.byteLength,
            fileName: "seni-membaca-mendalam.pdf",
            coverDataUrl: cover,
            readingStatus: "reading",
            isSample: true,
            pdfBytes: sampleBytes,
          };

          const sampleBookmark: BookmarkItem = {
            id: "sample-bm-1",
            bookId: sampleBook.id,
            page: 2,
            label: "Bab 1: Mengapa Kita Kehilangan Kedalaman",
            createdAt: now,
          };

          const sampleSummary: SummaryNote = {
            id: "sample-sum-1",
            bookId: sampleBook.id,
            jilidSnapshot: "Jilid I",
            pageStart: 1,
            pageEnd: 2,
            title: "Ritme Membaca Tenang ala Kertas Cetak",
            coreThesis:
              "Membaca dalam bingkai satu halaman yang tenang memperlambat laju mata sehingga gagasan penulis lebih mudah dicerna dan diingat.",
            keyPoints: [
              "Notifikasi dan guliran tanpa batas memecah konsentrasi saat membaca di layar.",
              "Tampilan satu halaman penuh memberi jeda berpikir bagi pembaca.",
              "Kecepatan yang lebih pelan justru memperkuat daya ingat jangka panjang.",
            ],
            takeaway:
              "Gunakan mode halaman tunggal dan catat batas bacaan setiap kali menutup buku.",
            rawNotes: "",
            source: "manual",
            createdAt: now,
            updatedAt: now,
          };

          await saveBook(sampleBook);
          await saveBookmark(sampleBookmark);
          await saveSummary(sampleSummary);
          localStorage.setItem(SAMPLE_SEEDED_KEY, "1");

          const { pdfBytes: _omit, ...sampleMeta } = sampleBook;
          loadedBooks = [sampleMeta];
          loadedBookmarks = [sampleBookmark];
          loadedSummaries = [sampleSummary];
        }

        if (!cancelled) {
          setBooks(loadedBooks);
          setBookmarks(loadedBookmarks);
          setSummaries(loadedSummaries);
          if (loadedBooks.length > 0) {
            setActiveBookId(loadedBooks[0].id);
          }
        }
      } catch (err) {
        console.error("Gagal memuat perpustakaan:", err);
      } finally {
        if (!cancelled) setIsInitializing(false);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const existingSeries = useMemo(() => {
    const s = new Set<string>();
    books.forEach((b) => {
      if (b.seriesName?.trim()) s.add(b.seriesName.trim());
    });
    return Array.from(s).sort();
  }, [books]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) || null,
    [books, activeBookId]
  );

  const handleOpenBook = useCallback(
    async (bookId: string, jumpToPage?: number) => {
      setIsOpeningBook(true);
      try {
        const bytes = await getBookBinary(bookId);
        if (!bytes) return;

        if (typeof jumpToPage === "number" && jumpToPage >= 1) {
          const targetBook = books.find((b) => b.id === bookId);
          const total = targetBook?.totalPages || 1;
          const clamped = Math.max(1, Math.min(jumpToPage, total));
          const now = Date.now();
          const status =
            clamped >= total ? "finished" : clamped > 1 ? "reading" : "unread";

          setBooks((prev) =>
            prev.map((b) =>
              b.id === bookId
                ? {
                    ...b,
                    currentPage: clamped,
                    lastReadAt: now,
                    readingStatus: status,
                  }
                : b
            )
          );
          await updateBookMeta(bookId, {
            currentPage: clamped,
            lastReadAt: now,
            readingStatus: status,
          });
          if (targetBook) saveProgressBackup(targetBook, clamped);
        }

        setActiveBookId(bookId);
        setActiveBookBytes(bytes);
        setActiveTab("reader");
      } finally {
        setIsOpeningBook(false);
      }
    },
    [books]
  );

  const handleNavigate = useCallback(
    (tab: AppTab) => {
      if (tab === "reader" && activeBookId && !activeBookBytes) {
        void handleOpenBook(activeBookId);
        return;
      }
      setActiveTab(tab);
    },
    [activeBookId, activeBookBytes, handleOpenBook]
  );

  // Automatic page progress persistence whenever user turns pages / scrolls
  const handleUpdatePage = useCallback(
    (bookId: string, page: number) => {
      const now = Date.now();
      let matchedBook: BookRecord | undefined;

      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== bookId) return b;
          matchedBook = b;
          const clamped = Math.max(1, Math.min(page, b.totalPages));
          const status =
            clamped >= b.totalPages
              ? "finished"
              : clamped > 1
                ? "reading"
                : "unread";
          saveProgressBackup(b, clamped);
          return {
            ...b,
            currentPage: clamped,
            lastReadAt: now,
            readingStatus: status,
          };
        })
      );

      if (writeTimerRef.current) {
        window.clearTimeout(writeTimerRef.current);
      }
      writeTimerRef.current = window.setTimeout(() => {
        const total = matchedBook?.totalPages || 1;
        const clamped = Math.max(1, Math.min(page, total));
        const status =
          clamped >= total ? "finished" : clamped > 1 ? "reading" : "unread";
        void updateBookMeta(bookId, {
          currentPage: clamped,
          lastReadAt: now,
          readingStatus: status,
        });
      }, 150);
    },
    []
  );

  const handleBookAdded = async (newBook: BookWithBinary) => {
    await saveBook(newBook);
    saveProgressBackup(newBook, newBook.currentPage);
    const { pdfBytes, ...meta } = newBook;
    setBooks((prev) => [meta, ...prev]);
    setActiveBookId(newBook.id);
    setActiveBookBytes(pdfBytes);
    setActiveTab("reader");
  };

  const handleSaveJilidMeta = async (
    bookId: string,
    patch: Partial<BookRecord>
  ) => {
    const updated = await updateBookMeta(bookId, patch);
    if (updated) {
      saveProgressBackup(updated, updated.currentPage);
      setBooks((prev) => prev.map((b) => (b.id === bookId ? updated : b)));
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    await deleteBookAndRelated(bookId);
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    setBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
    setSummaries((prev) => prev.filter((s) => s.bookId !== bookId));
    if (activeBookId === bookId) {
      setActiveBookId(null);
      setActiveBookBytes(null);
      setActiveTab("library");
    }
  };

  const handleSaveBookmark = async (bookmark: BookmarkItem) => {
    await saveBookmark(bookmark);
    setBookmarks((prev) => {
      const filtered = prev.filter((b) => b.id !== bookmark.id);
      return [...filtered, bookmark].sort((a, b) => a.page - b.page);
    });
  };

  const handleDeleteBookmark = async (bookmarkId: string) => {
    await deleteBookmark(bookmarkId);
    setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
  };

  const handleSaveSummary = async (summary: SummaryNote) => {
    await saveSummary(summary);
    setSummaries((prev) => {
      const filtered = prev.filter((s) => s.id !== summary.id);
      return [summary, ...filtered].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  };

  const handleDeleteSummary = async (summaryId: string) => {
    await deleteSummary(summaryId);
    setSummaries((prev) => prev.filter((s) => s.id !== summaryId));
  };

  const handleDropPdfFromLibrary = (file: File) => {
    setDroppedFile(file);
    setIsUploadOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#18181B]">
      <TopBar
        activeTab={activeTab}
        onNavigate={handleNavigate}
        onOpenUpload={() => setIsUploadOpen(true)}
        hasActiveBook={Boolean(activeBook)}
      />

      {isInitializing || isOpeningBook ? (
        <div className="flex h-[65vh] items-center justify-center gap-2.5 text-sm text-[#52525B]">
          <Loader2 className="h-5 w-5 animate-spin text-[#BE123C]" />
          <span>
            {isOpeningBook
              ? "Membuka halaman terakhir buku..."
              : "Menyiapkan rak buku Anda..."}
          </span>
        </div>
      ) : activeTab === "reader" && activeBook && activeBookBytes ? (
        <ReaderView
          book={activeBook}
          pdfBytes={activeBookBytes}
          bookmarks={bookmarks}
          summaries={summaries}
          onBackToLibrary={() => setActiveTab("library")}
          onUpdatePage={handleUpdatePage}
          onEditJilid={(b) => setEditingJilidBook(b)}
          onSaveBookmark={handleSaveBookmark}
          onDeleteBookmark={handleDeleteBookmark}
          onSaveSummary={handleSaveSummary}
          onDeleteSummary={handleDeleteSummary}
        />
      ) : activeTab === "jilid" ? (
        <JilidView
          books={books}
          bookmarks={bookmarks}
          summaries={summaries}
          onOpenBook={(id, page) => void handleOpenBook(id, page)}
          onEditJilid={(b) => setEditingJilidBook(b)}
        />
      ) : activeTab === "summaries" ? (
        <SummariesHubView
          books={books}
          summaries={summaries}
          onOpenBookAtPage={(id, page) => void handleOpenBook(id, page)}
          onDeleteSummary={handleDeleteSummary}
        />
      ) : (
        <LibraryView
          books={books}
          bookmarks={bookmarks}
          summaries={summaries}
          onOpenBook={(id, page) => void handleOpenBook(id, page)}
          onEditJilid={(b) => setEditingJilidBook(b)}
          onDeleteBook={handleDeleteBook}
          onOpenUpload={() => setIsUploadOpen(true)}
          onDropPdfFile={handleDropPdfFromLibrary}
        />
      )}

      <UploadBookModal
        isOpen={isUploadOpen}
        initialFile={droppedFile}
        onClose={() => {
          setIsUploadOpen(false);
          setDroppedFile(null);
        }}
        onBookAdded={handleBookAdded}
        existingSeries={existingSeries}
      />

      <JilidModal
        book={editingJilidBook}
        onClose={() => setEditingJilidBook(null)}
        onSave={handleSaveJilidMeta}
        existingSeries={existingSeries}
      />
    </div>
  );
}
