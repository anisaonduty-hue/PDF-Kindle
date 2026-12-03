import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, X, BookOpen, AlertCircle, BookmarkCheck } from "lucide-react";
import type { BookWithBinary } from "../types";
import {
  destroyPdfDocument,
  extractPdfMetadata,
  loadPdfDocument,
  renderCoverDataUrl,
} from "../utils/pdfHelper";
import { getSavedProgressByFile } from "../App";

interface UploadBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBookAdded: (book: BookWithBinary) => Promise<void>;
  existingSeries: string[];
  initialFile?: File | null;
}

export function UploadBookModal({
  isOpen,
  onClose,
  onBookAdded,
  existingSeries,
  initialFile,
}: UploadBookModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [jilid, setJilid] = useState("Jilid 1");
  const [seriesName, setSeriesName] = useState("");
  const [startPage, setStartPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [coverDataUrl, setCoverDataUrl] = useState<string | undefined>(
    undefined
  );
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [restoredFromHistory, setRestoredFromHistory] = useState<number | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  const resetForm = useCallback(() => {
    setSelectedFile(null);
    setTitle("");
    setAuthor("");
    setJilid("Jilid 1");
    setSeriesName("");
    setStartPage(1);
    setTotalPages(0);
    setCoverDataUrl(undefined);
    setPdfBuffer(null);
    setErrorMsg(null);
    setRestoredFromHistory(null);
    setIsParsing(false);
    setIsSaving(false);
  }, []);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const processFile = useCallback(async (file: File) => {
    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMsg("Harap pilih berkas dengan format .pdf");
      return;
    }

    setErrorMsg(null);
    setRestoredFromHistory(null);
    setIsParsing(true);
    setSelectedFile(file);

    try {
      const buffer = await file.arrayBuffer();
      const pdfDoc = await loadPdfDocument(buffer);
      const meta = await extractPdfMetadata(pdfDoc, file.name);
      const cover = await renderCoverDataUrl(pdfDoc, 380);

      const savedPage = getSavedProgressByFile(file.name, file.size);
      const restoredPage =
        savedPage && savedPage <= meta.totalPages ? savedPage : null;

      setPdfBuffer(buffer);
      setTitle(meta.title);
      setAuthor(meta.author);
      setTotalPages(meta.totalPages);
      setCoverDataUrl(cover);
      setStartPage(restoredPage ?? 1);
      setRestoredFromHistory(restoredPage);
      await destroyPdfDocument(pdfDoc);
    } catch (err) {
      console.error(err);
      setErrorMsg(
        "Berkas PDF gagal dibaca. Pastikan berkas tidak rusak atau terkunci kata sandi."
      );
      setSelectedFile(null);
    } finally {
      setIsParsing(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialFile) {
      void processFile(initialFile);
    }
  }, [isOpen, initialFile, processFile]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfBuffer || !selectedFile) return;

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const safePage = Math.max(1, Math.min(startPage, totalPages || 1));
      const now = Date.now();
      const newBook: BookWithBinary = {
        id: crypto.randomUUID(),
        title: title.trim() || selectedFile.name.replace(/\.pdf$/i, ""),
        author: author.trim() || "Penulis Tidak Diketahui",
        jilid: jilid.trim() || "Jilid 1",
        seriesName: seriesName.trim(),
        totalPages: totalPages || 1,
        currentPage: safePage,
        lastReadAt: now,
        addedAt: now,
        fileSize: selectedFile.size,
        fileName: selectedFile.name,
        coverDataUrl,
        readingStatus: safePage >= (totalPages || 1) ? "finished" : safePage > 1 ? "reading" : "unread",
        pdfBytes: pdfBuffer,
      };

      await onBookAdded(newBook);
      handleClose();
    } catch (err) {
      console.error(err);
      setErrorMsg("Gagal menyimpan buku ke penyimpanan lokal peramban.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-6 py-4">
          <h2
            id="upload-modal-title"
            className="font-editorial text-xl font-semibold text-[#18181B]"
          >
            Masukkan Buku PDF Baru
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-3 text-sm text-[#9F1239]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!selectedFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processFile(dropped);
              }}
              onClick={() => inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                isDragging
                  ? "border-[#BE123C] bg-[#FFF1F2]/50"
                  : "border-[#D4D4D8] bg-[#FAFAFA] hover:border-[#A1A1AA]"
              }`}
            >
              <FileUp className="mb-3 h-9 w-9 text-[#52525B]" />
              <p className="text-sm font-semibold text-[#18181B]">
                Pilih berkas PDF dari perangkat atau seret ke sini
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                Mendukung buku digital, makalah, novel, atau modul kuliah (.pdf)
              </p>
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[140px_1fr]">
              {/* Cover preview */}
              <div className="flex flex-col items-center">
                <div className="relative aspect-[3/4] w-32 overflow-hidden rounded-md border border-[#E4E4E7] bg-[#F4F4F5] shadow-sm">
                  {coverDataUrl ? (
                    <img
                      src={coverDataUrl}
                      alt={title || "Sampul PDF"}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center">
                      <BookOpen className="mb-2 h-7 w-7 text-[#71717A]" />
                      <span className="text-[11px] text-[#71717A] line-clamp-3">
                        {title || selectedFile.name}
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => resetForm()}
                  className="mt-2.5 text-xs font-medium text-[#BE123C] hover:underline cursor-pointer"
                >
                  Ganti berkas
                </button>
              </div>

              {/* Metadata inputs */}
              <div className="space-y-3.5">
                {isParsing ? (
                  <p className="text-sm text-[#52525B]">
                    Membaca halaman dan membuat pratinjau sampul PDF...
                  </p>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="book-title"
                        className="block text-xs font-medium text-[#52525B]"
                      >
                        Judul Buku
                      </label>
                      <input
                        id="book-title"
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
                          htmlFor="book-author"
                          className="block text-xs font-medium text-[#52525B]"
                        >
                          Penulis
                        </label>
                        <input
                          id="book-author"
                          type="text"
                          value={author}
                          onChange={(e) => setAuthor(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="book-jilid"
                          className="block text-xs font-medium text-[#52525B]"
                        >
                          Jilid / Bagian
                        </label>
                        <input
                          id="book-jilid"
                          type="text"
                          placeholder="mis. Jilid 1"
                          value={jilid}
                          onChange={(e) => setJilid(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="book-series"
                          className="block text-xs font-medium text-[#52525B]"
                        >
                          Nama Seri / Rak (Opsional)
                        </label>
                        <input
                          id="book-series"
                          list="series-suggestions"
                          type="text"
                          placeholder="mis. Filsafat, Novel, Kuliah"
                          value={seriesName}
                          onChange={(e) => setSeriesName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
                        />
                        <datalist id="series-suggestions">
                          {existingSeries.map((s) => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label
                          htmlFor="book-start-page"
                          className="block text-xs font-medium text-[#52525B]"
                        >
                          Sudah Dibaca Sampai Hal. (dari{" "}
                          <span className="font-mono-num">{totalPages}</span>)
                        </label>
                        <input
                          id="book-start-page"
                          type="number"
                          min={1}
                          max={Math.max(1, totalPages)}
                          value={startPage}
                          onChange={(e) =>
                            setStartPage(
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="font-mono-num mt-1 w-full rounded-lg border border-[#D4D4D8] px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
                        />
                      </div>
                    </div>

                    {restoredFromHistory && (
                      <div className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] px-3 py-2 text-xs text-[#18181B]">
                        <BookmarkCheck className="h-4 w-4 shrink-0 text-[#BE123C]" />
                        <span>
                          Progres bacaan sebelumnya ditemukan: otomatis
                          dilanjutkan dari{" "}
                          <strong className="font-mono-num">
                            Halaman {restoredFromHistory}
                          </strong>
                          .
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E4E7] pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-[#D4D4D8] px-4 py-2 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!pdfBuffer || isParsing || isSaving}
              className="rounded-lg bg-[#18181B] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {isSaving ? "Menyimpan..." : "Simpan ke Rak Buku"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
