import { useMemo } from "react";
import { BookOpen, Pencil, BookmarkCheck } from "lucide-react";
import type { BookRecord, BookmarkItem, SummaryNote } from "../types";

interface JilidViewProps {
  books: BookRecord[];
  bookmarks: BookmarkItem[];
  summaries: SummaryNote[];
  onOpenBook: (bookId: string, page?: number) => void;
  onEditJilid: (book: BookRecord) => void;
}

export function JilidView({
  books,
  bookmarks,
  summaries,
  onOpenBook,
  onEditJilid,
}: JilidViewProps) {
  const groups = useMemo(() => {
    const map = new Map<string, BookRecord[]>();
    for (const book of books) {
      const key = book.seriesName?.trim() || "Koleksi Umum";
      const list = map.get(key) || [];
      list.push(book);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .map(([series, items]) => ({
        series,
        items: [...items].sort((a, b) =>
          a.jilid.localeCompare(b.jilid, "id", { numeric: true })
        ),
      }))
      .sort((a, b) => a.series.localeCompare(b.series, "id"));
  }, [books]);

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 space-y-8">
      <div className="border-b border-[#E4E4E7] pb-6">
        <h1 className="font-editorial text-3xl font-semibold text-[#18181B]">
          Daftar Jilid &amp; Batas Baca
        </h1>
        <p className="mt-1.5 text-sm text-[#52525B]">
          Pantau pembagian jilid, halaman terakhir yang Anda baca, dan penanda
          khusus pada setiap buku PDF.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4E7] bg-white p-10 text-center text-sm text-[#52525B]">
          Belum ada buku PDF di perpustakaan. Masukkan PDF untuk mulai menyusun
          jilid bacaan Anda.
        </div>
      ) : (
        <div className="space-y-10">
          {groups.map((group) => {
            const totalPages = group.items.reduce(
              (acc, b) => acc + b.totalPages,
              0
            );
            const readPages = group.items.reduce(
              (acc, b) => acc + b.currentPage,
              0
            );
            const seriesPct =
              totalPages > 0 ? Math.round((readPages / totalPages) * 100) : 0;

            return (
              <section key={group.series} className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <h2 className="font-editorial text-2xl font-semibold text-[#18181B]">
                    {group.series}
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    <span className="font-mono-num">{group.items.length}</span>{" "}
                    jilid
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    Progres gabungan{" "}
                    <span className="font-mono-num font-semibold text-[#18181B]">
                      {seriesPct}%
                    </span>
                  </p>
                </div>

                <div className="divide-y divide-[#E4E4E7] rounded-xl border border-[#E4E4E7] bg-white">
                  {group.items.map((book) => {
                    const pct = Math.min(
                      100,
                      Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100)
                    );
                    const bookBookmarks = bookmarks.filter(
                      (bm) => bm.bookId === book.id
                    );
                    const bookSummaries = summaries.filter(
                      (s) => s.bookId === book.id
                    );

                    return (
                      <div
                        key={book.id}
                        className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          <div className="h-20 w-14 shrink-0 overflow-hidden rounded border border-[#E4E4E7] bg-[#F4F4F5]">
                            {book.coverDataUrl ? (
                              <img
                                src={book.coverDataUrl}
                                alt={book.title}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#27272A] text-[10px] text-white">
                                PDF
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A]">
                              <span className="font-semibold text-[#BE123C]">
                                {book.jilid}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{book.author}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">
                                {bookSummaries.length} ringkasan
                              </span>
                            </div>

                            <h3 className="font-editorial text-lg font-semibold text-[#18181B] truncate">
                              {book.title}
                            </h3>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-[#52525B]">
                              <span className="inline-flex items-center gap-1.5">
                                <BookmarkCheck className="h-3.5 w-3.5 text-[#BE123C]" />
                                Sampai halaman{" "}
                                <strong className="font-mono-num text-[#18181B]">
                                  {book.currentPage}
                                </strong>{" "}
                                dari{" "}
                                <span className="font-mono-num">
                                  {book.totalPages}
                                </span>{" "}
                                (<span className="font-mono-num">{pct}%</span>)
                              </span>

                              {bookBookmarks.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Penanda:{" "}
                                    {bookBookmarks
                                      .slice(0, 3)
                                      .map((bm) => `Hal. ${bm.page}`)
                                      .join(", ")}
                                    {bookBookmarks.length > 3 ? "..." : ""}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditJilid(book)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D8] px-3 py-2 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5] whitespace-nowrap cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Ubah Jilid / Batas</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenBook(book.id, book.currentPage)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Lanjut Hal. {book.currentPage}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
