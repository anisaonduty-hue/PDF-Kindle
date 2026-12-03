import { useMemo, useState } from "react";
import {
  BookOpen,
  Bookmark,
  FilePlus2,
  Pencil,
  Search,
  Trash2,
  FileText,
} from "lucide-react";
import type { BookRecord, BookmarkItem, SummaryNote } from "../types";

interface LibraryViewProps {
  books: BookRecord[];
  bookmarks: BookmarkItem[];
  summaries: SummaryNote[];
  onOpenBook: (bookId: string, page?: number) => void;
  onEditJilid: (book: BookRecord) => void;
  onDeleteBook: (bookId: string) => Promise<void>;
  onOpenUpload: () => void;
  onDropPdfFile: (file: File) => void;
}

type StatusFilter = "all" | "reading" | "unread" | "finished";

export function LibraryView({
  books,
  bookmarks,
  summaries,
  onOpenBook,
  onEditJilid,
  onDeleteBook,
  onOpenUpload,
  onDropPdfFile,
}: LibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const seriesList = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      if (b.seriesName?.trim()) set.add(b.seriesName.trim());
    });
    return Array.from(set).sort();
  }, [books]);

  const featuredBook = useMemo(() => {
    if (books.length === 0) return null;
    const sorted = [...books].sort((a, b) => b.lastReadAt - a.lastReadAt);
    return sorted[0];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (statusFilter !== "all" && b.readingStatus !== statusFilter) {
        return false;
      }
      if (seriesFilter !== "all" && (b.seriesName || "") !== seriesFilter) {
        return false;
      }
      if (q) {
        const hay = `${b.title} ${b.author} ${b.jilid} ${b.seriesName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [books, searchQuery, statusFilter, seriesFilter]);

  const getProgressPercent = (book: BookRecord) => {
    if (!book.totalPages || book.totalPages <= 1) {
      return book.currentPage >= 1 ? 100 : 0;
    }
    return Math.min(
      100,
      Math.max(1, Math.round((book.currentPage / book.totalPages) * 100))
    );
  };

  const countBookmarks = (bookId: string) =>
    bookmarks.filter((bm) => bm.bookId === bookId).length;

  const countSummaries = (bookId: string) =>
    summaries.filter((s) => s.bookId === bookId).length;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (
      file &&
      (file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf"))
    ) {
      onDropPdfFile(file);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className="mx-auto max-w-[1320px] px-6 py-8 space-y-10"
    >
      {isDraggingOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#18181B]/60 backdrop-blur-[2px] pointer-events-none">
          <div className="rounded-xl border-2 border-dashed border-white bg-[#18181B] px-10 py-8 text-center text-white shadow-2xl">
            <FilePlus2 className="mx-auto mb-3 h-10 w-10" />
            <p className="font-editorial text-xl font-medium">
              Lepaskan berkas PDF untuk ditambahkan ke rak
            </p>
          </div>
        </div>
      )}

      {/* Spotlight: Continue Reading */}
      {featuredBook ? (
        <section
          aria-labelledby="featured-heading"
          className="grid grid-cols-1 items-stretch gap-8 rounded-2xl border border-[#E4E4E7] bg-white p-6 md:grid-cols-[1fr_240px] md:p-8"
        >
          <div className="flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wide text-[#BE123C]">
                Lanjutkan Membaca
              </p>
              <h1
                id="featured-heading"
                className="font-editorial text-3xl font-semibold tracking-tight text-[#18181B] md:text-4xl [text-wrap:balance]"
              >
                {featuredBook.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#52525B]">
                <span>{featuredBook.author}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#18181B]">
                  {featuredBook.jilid}
                </span>
                {featuredBook.seriesName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{featuredBook.seriesName}</span>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-[#52525B]">
                  <span>
                    Sampai halaman{" "}
                    <strong className="font-mono-num text-[#18181B]">
                      {featuredBook.currentPage}
                    </strong>{" "}
                    dari{" "}
                    <span className="font-mono-num">
                      {featuredBook.totalPages}
                    </span>
                  </span>
                  <span className="font-mono-num font-semibold text-[#18181B]">
                    {getProgressPercent(featuredBook)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F4F5]">
                  <div
                    className="h-full bg-[#BE123C] transition-all duration-300"
                    style={{ width: `${getProgressPercent(featuredBook)}%` }}
                  />
                </div>
                <div className="flex items-center gap-4 text-xs text-[#71717A]">
                  <span className="font-mono-num">
                    {countBookmarks(featuredBook.id)} penanda halaman
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {countSummaries(featuredBook.id)} catatan ringkasan
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenBook(featuredBook.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Buka Halaman {featuredBook.currentPage}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditJilid(featuredBook)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D4D4D8] bg-white px-4 py-2.5 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap cursor-pointer"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Atur Jilid &amp; Batas Baca</span>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenBook(featuredBook.id)}
            className="group relative mx-auto aspect-[3/4] w-48 overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] shadow-sm transition-transform duration-200 hover:-translate-y-0.5 md:mx-0 md:w-full cursor-pointer"
          >
            {featuredBook.coverDataUrl ? (
              <img
                src={featuredBook.coverDataUrl}
                alt={`Sampul ${featuredBook.title}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col justify-between bg-[#18181B] p-5 text-left text-white">
                <span className="text-xs text-[#A1A1AA]">
                  {featuredBook.jilid}
                </span>
                <span className="font-editorial text-lg font-medium leading-snug">
                  {featuredBook.title}
                </span>
              </div>
            )}
            {/* Tactile silk bookmark ribbon */}
            <div
              aria-hidden="true"
              className="absolute right-4 top-0 h-11 w-6 bg-[#BE123C] shadow-sm"
              style={{
                clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)",
              }}
            />
          </button>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-10 text-center">
          <BookOpen className="mx-auto mb-4 h-10 w-10 text-[#52525B]" />
          <h1 className="font-editorial text-2xl font-semibold text-[#18181B]">
            Rak Buku Anda Masih Kosong
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#52525B]">
            Masukkan berkas PDF pertama Anda untuk mulai membaca dengan tenang,
            menandai jilid serta halaman terakhir, dan menulis ringkasan.
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#18181B] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#27272A] cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Masukkan PDF Pertama</span>
          </button>
        </section>
      )}

      {/* Filter & Search Toolbar */}
      <section aria-label="Koleksi Buku" className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#E4E4E7] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Filter status baca"
              className="inline-flex items-center gap-1 rounded-lg bg-[#ECECE8] p-1"
            >
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "reading", label: "Sedang Dibaca" },
                  { id: "unread", label: "Belum Dibaca" },
                  { id: "finished", label: "Selesai" },
                ] as Array<{ id: StatusFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {seriesList.length > 0 && (
              <select
                aria-label="Filter berdasarkan seri"
                value={seriesFilter}
                onChange={(e) => setSeriesFilter(e.target.value)}
                className="rounded-lg border border-[#D4D4D8] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] focus:border-[#18181B] focus:outline-none"
              >
                <option value="all">Semua Seri / Rak</option>
                {seriesList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 lg:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, penulis, jilid..."
                className="w-full rounded-lg border border-[#D4D4D8] bg-white py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#18181B] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Book Grid */}
        {filteredBooks.length === 0 ? (
          <div className="rounded-xl border border-[#E4E4E7] bg-white px-6 py-12 text-center">
            <p className="text-sm text-[#52525B]">
              Tidak ada buku PDF yang cocok dengan pencarian atau filter saat
              ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredBooks.map((book) => {
              const pct = getProgressPercent(book);
              const bmCount = countBookmarks(book.id);
              const sumCount = countSummaries(book.id);
              const isConfirming = confirmDeleteId === book.id;

              return (
                <article
                  key={book.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-4 transition-shadow hover:shadow-sm"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenBook(book.id)}
                      className="group relative mb-4 block aspect-[3/4] w-full overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] cursor-pointer"
                    >
                      {book.coverDataUrl ? (
                        <img
                          src={book.coverDataUrl}
                          alt={`Sampul ${book.title}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col justify-between bg-[#27272A] p-4 text-left text-white">
                          <span className="text-xs text-[#D4D4D8]">
                            {book.jilid}
                          </span>
                          <span className="font-editorial text-base font-medium leading-snug">
                            {book.title}
                          </span>
                        </div>
                      )}

                      {book.currentPage > 1 && (
                        <div
                          aria-hidden="true"
                          className="absolute right-3 top-0 h-8 w-4 bg-[#BE123C]"
                          style={{
                            clipPath:
                              "polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)",
                          }}
                        />
                      )}
                    </button>

                    {/* Clean unboxed metadata */}
                    <div className="flex items-center gap-1.5 text-xs text-[#71717A]">
                      <span className="font-medium text-[#18181B]">
                        {book.jilid}
                      </span>
                      {book.seriesName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{book.seriesName}</span>
                        </>
                      )}
                    </div>

                    <h2
                      onClick={() => onOpenBook(book.id)}
                      className="font-editorial mt-1.5 cursor-pointer text-lg font-semibold leading-snug text-[#18181B] line-clamp-2 hover:text-[#BE123C]"
                    >
                      {book.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#52525B] truncate">
                      {book.author}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3 pt-3 border-t border-[#F4F4F5]">
                    {/* Reading progress */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#52525B]">
                        <span className="font-mono-num">
                          Hal. {book.currentPage} / {book.totalPages}
                        </span>
                        <span className="font-mono-num font-medium text-[#18181B]">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F4F4F5]">
                        <div
                          className="h-full bg-[#BE123C]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#71717A]">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        {bmCount}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        {sumCount} ringkasan
                      </span>
                    </div>

                    {/* Actions */}
                    {isConfirming ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FFF1F2] px-2.5 py-1.5 text-xs">
                        <span className="font-medium text-[#9F1239]">
                          Hapus buku?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteBook(book.id);
                            }}
                            className="font-semibold text-[#BE123C] hover:underline cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenBook(book.id)}
                          className="flex-1 rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
                        >
                          Baca
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditJilid(book)}
                          title="Atur jilid & batas halaman"
                          aria-label={`Atur jilid ${book.title}`}
                          className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(book.id)}
                          title="Hapus buku"
                          aria-label={`Hapus ${book.title}`}
                          className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] transition-colors hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
