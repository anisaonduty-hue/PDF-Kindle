import { useState, useEffect } from "react";
import { X, BookmarkCheck } from "lucide-react";
import type { BookRecord } from "../types";

interface JilidModalProps {
  book: BookRecord | null;
  onClose: () => void;
  onSave: (
    bookId: string,
    patch: Partial<BookRecord>
  ) => Promise<void>;
  existingSeries: string[];
}

export function JilidModal({
  book,
  onClose,
  onSave,
  existingSeries,
}: JilidModalProps) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [jilid, setJilid] = useState("");
  const [seriesName, setSeriesName] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (book) {
      setTitle(book.title);
      setAuthor(book.author);
      setJilid(book.jilid);
      setSeriesName(book.seriesName || "");
      setCurrentPage(book.currentPage);
    }
  }, [book]);

  if (!book) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const clampedPage = Math.max(1, Math.min(currentPage, book.totalPages));
      const status =
        clampedPage >= book.totalPages
          ? "finished"
          : clampedPage > 1
            ? "reading"
            : "unread";
      await onSave(book.id, {
        title: title.trim() || book.title,
        author: author.trim() || book.author,
        jilid: jilid.trim() || "Jilid 1",
        seriesName: seriesName.trim(),
        currentPage: clampedPage,
        readingStatus: status,
        lastReadAt: Date.now(),
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jilid-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E4E4E7] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-6 py-4">
          <h2
            id="jilid-modal-title"
            className="font-editorial text-xl font-semibold text-[#18181B]"
          >
            Atur Jilid &amp; Batas Baca
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="edit-title"
              className="block text-xs font-medium text-[#52525B]"
            >
              Judul Buku
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-author"
                className="block text-xs font-medium text-[#52525B]"
              >
                Penulis
              </label>
              <input
                id="edit-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-jilid"
                className="block text-xs font-medium text-[#52525B]"
              >
                Jilid / Bagian
              </label>
              <input
                id="edit-jilid"
                type="text"
                placeholder="Jilid 1"
                value={jilid}
                onChange={(e) => setJilid(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-series"
              className="block text-xs font-medium text-[#52525B]"
            >
              Nama Seri / Rak Koleksi
            </label>
            <input
              id="edit-series"
              list="edit-series-list"
              type="text"
              placeholder="mis. Serial Sejarah, Bahan Kuliah"
              value={seriesName}
              onChange={(e) => setSeriesName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
            />
            <datalist id="edit-series-list">
              {existingSeries.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] p-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="edit-page"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#18181B]"
              >
                <BookmarkCheck className="h-4 w-4 text-[#BE123C]" />
                <span>Penanda Sampai Halaman</span>
              </label>
              <span className="font-mono-num text-xs text-[#71717A]">
                Total {book.totalPages} hal.
              </span>
            </div>

            <div className="mt-3 flex items-center gap-4">
              <input
                type="range"
                min={1}
                max={Math.max(1, book.totalPages)}
                value={currentPage}
                onChange={(e) => setCurrentPage(Number(e.target.value))}
                className="flex-1 accent-[#BE123C]"
              />
              <input
                id="edit-page"
                type="number"
                min={1}
                max={Math.max(1, book.totalPages)}
                value={currentPage}
                onChange={(e) =>
                  setCurrentPage(
                    Math.max(
                      1,
                      Math.min(book.totalPages, Number(e.target.value) || 1)
                    )
                  )
                }
                className="font-mono-num w-20 rounded-lg border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-center text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E4E7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D4D4D8] px-4 py-2 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-[#18181B] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
