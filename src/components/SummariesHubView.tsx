import { useMemo, useState } from "react";
import {
  Search,
  Copy,
  Check,
  Download,
  Trash2,
  BookOpen,
} from "lucide-react";
import type { BookRecord, SummaryNote } from "../types";

interface SummariesHubViewProps {
  books: BookRecord[];
  summaries: SummaryNote[];
  onOpenBookAtPage: (bookId: string, page: number) => void;
  onDeleteSummary: (summaryId: string) => Promise<void>;
}

export function SummariesHubView({
  books,
  summaries,
  onOpenBookAtPage,
  onDeleteSummary,
}: SummariesHubViewProps) {
  const [query, setQuery] = useState("");
  const [selectedBookId, setSelectedBookId] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bookMap = useMemo(() => {
    const map = new Map<string, BookRecord>();
    books.forEach((b) => map.set(b.id, b));
    return map;
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return summaries.filter((s) => {
      if (selectedBookId !== "all" && s.bookId !== selectedBookId) {
        return false;
      }
      if (q) {
        const book = bookMap.get(s.bookId);
        const hay = `${s.title} ${s.coreThesis} ${s.keyPoints.join(" ")} ${s.takeaway} ${s.rawNotes} ${book?.title || ""} ${book?.jilid || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summaries, selectedBookId, query, bookMap]);

  const formatMarkdown = (note: SummaryNote) => {
    const book = bookMap.get(note.bookId);
    const lines: string[] = [
      `# ${note.title}`,
      `**Buku:** ${book?.title || "Dokumen PDF"} (${note.jilidSnapshot || book?.jilid || ""})`,
      `**Halaman:** ${note.pageStart === note.pageEnd ? `Hal. ${note.pageStart}` : `Hal. ${note.pageStart}–${note.pageEnd}`}`,
      "",
    ];
    if (note.coreThesis) {
      lines.push("## Intisari", note.coreThesis, "");
    }
    if (note.keyPoints.length > 0) {
      lines.push(
        "## Poin Penting",
        ...note.keyPoints.map((p) => `- ${p}`),
        ""
      );
    }
    if (note.takeaway) {
      lines.push("## Kesimpulan & Catatan Kunci", note.takeaway, "");
    }
    if (note.rawNotes) {
      lines.push("## Catatan Pribadi", note.rawNotes, "");
    }
    return lines.join("\n");
  };

  const handleCopy = async (note: SummaryNote) => {
    try {
      await navigator.clipboard.writeText(formatMarkdown(note));
      setCopiedId(note.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard denied silently
    }
  };

  const handleDownload = (note: SummaryNote) => {
    const blob = new Blob([formatMarkdown(note)], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "ringkasan"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E4E4E7] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-semibold text-[#18181B]">
            Arsip Ringkasan Bacaan
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B]">
            Kumpulan intisari, poin penting, dan catatan pribadi dari seluruh
            buku PDF yang telah Anda rangkum.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter buku"
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="rounded-lg border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#18181B] focus:border-[#18181B] focus:outline-none"
          >
            <option value="all">Semua Buku</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({b.jilid})
              </option>
            ))}
          </select>

          <div className="relative w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari dalam ringkasan..."
              className="w-full rounded-lg border border-[#D4D4D8] bg-white py-2 pl-9 pr-3 text-sm text-[#18181B] placeholder:text-[#71717A] focus:border-[#18181B] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4E7] bg-white p-10 text-center text-sm text-[#52525B]">
          Belum ada ringkasan tersimpan. Buka buku dari Rak Buku lalu gunakan
          panel <strong>Ringkasan</strong> untuk menulis atau membuat ringkasan
          otomatis dari halaman yang Anda baca.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {filtered.map((note) => {
            const book = bookMap.get(note.bookId);
            const pageLabel =
              note.pageStart === note.pageEnd
                ? `Halaman ${note.pageStart}`
                : `Halaman ${note.pageStart}–${note.pageEnd}`;

            return (
              <article
                key={note.id}
                className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-white p-6"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#18181B]">
                        {book?.title || "Buku PDF"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{note.jilidSnapshot || book?.jilid}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-[#BE123C]">
                        {pageLabel}
                      </span>
                    </div>
                    <span>
                      {note.source === "ai"
                        ? "Ringkasan AI + Editor"
                        : "Catatan Manual"}
                    </span>
                  </div>

                  <h2 className="font-editorial text-xl font-semibold text-[#18181B]">
                    {note.title}
                  </h2>

                  {note.coreThesis && (
                    <p className="text-sm leading-relaxed text-[#27272A]">
                      {note.coreThesis}
                    </p>
                  )}

                  {note.keyPoints.length > 0 && (
                    <ul className="space-y-1.5 border-t border-[#F4F4F5] pt-3 text-sm text-[#3F3F46] list-disc pl-5">
                      {note.keyPoints.map((pt, i) => (
                        <li key={i} className="leading-relaxed">
                          {pt}
                        </li>
                      ))}
                    </ul>
                  )}

                  {note.takeaway && (
                    <div className="rounded-lg bg-[#F7F7F5] p-3.5 text-sm text-[#18181B]">
                      <span className="block text-xs font-semibold text-[#52525B] mb-1">
                        Kesimpulan Kunci
                      </span>
                      {note.takeaway}
                    </div>
                  )}

                  {note.rawNotes && (
                    <p className="text-sm italic text-[#52525B] whitespace-pre-wrap">
                      {note.rawNotes}
                    </p>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F4F5] pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenBookAtPage(note.bookId, note.pageStart)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] hover:text-[#BE123C] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Buka Halaman {note.pageStart}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(note)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
                    >
                      {copiedId === note.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(note)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-medium text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>.md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteSummary(note.id)}
                      aria-label={`Hapus ringkasan ${note.title}`}
                      className="rounded-lg border border-[#E4E4E7] p-1.5 text-[#52525B] hover:bg-[#FFF1F2] hover:text-[#BE123C] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
