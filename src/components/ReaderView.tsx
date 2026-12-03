import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileText,
  List,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  X,
  Check,
  AlertCircle,
  Loader2,
  Copy,
  Pencil,
} from "lucide-react";
import type {
  BookRecord,
  BookmarkItem,
  ReaderTheme,
  ReaderViewMode,
  SummaryNote,
  TocEntry,
} from "../types";
import {
  destroyPdfDocument,
  extractOutline,
  extractPagesTextRange,
  extractPageText,
  loadPdfDocument,
} from "../utils/pdfHelper";

interface ReaderViewProps {
  book: BookRecord;
  pdfBytes: ArrayBuffer;
  bookmarks: BookmarkItem[];
  summaries: SummaryNote[];
  onBackToLibrary: () => void;
  onUpdatePage: (bookId: string, page: number) => void;
  onEditJilid: (book: BookRecord) => void;
  onSaveBookmark: (bookmark: BookmarkItem) => Promise<void>;
  onDeleteBookmark: (bookmarkId: string) => Promise<void>;
  onSaveSummary: (summary: SummaryNote) => Promise<void>;
  onDeleteSummary: (summaryId: string) => Promise<void>;
}

const THEME_STYLES: Record<
  ReaderTheme,
  {
    shellBg: string;
    surfaceBg: string;
    border: string;
    text: string;
    muted: string;
    canvasShadow: string;
    inputBg: string;
  }
> = {
  paper: {
    shellBg: "bg-[#F3EDE0]",
    surfaceBg: "bg-[#FAF6EE]",
    border: "border-[#E3DAC6]",
    text: "text-[#1F1D1A]",
    muted: "text-[#6B6254]",
    canvasShadow: "shadow-[0_8px_30px_rgba(31,29,26,0.08)]",
    inputBg: "bg-[#F3EDE0]",
  },
  white: {
    shellBg: "bg-[#F4F4F5]",
    surfaceBg: "bg-white",
    border: "border-[#E4E4E7]",
    text: "text-[#18181B]",
    muted: "text-[#71717A]",
    canvasShadow: "shadow-[0_8px_30px_rgba(0,0,0,0.06)]",
    inputBg: "bg-[#F4F4F5]",
  },
  night: {
    shellBg: "bg-[#111110]",
    surfaceBg: "bg-[#1B1B19]",
    border: "border-[#2E2E2B]",
    text: "text-[#E7E5E0]",
    muted: "text-[#A19E95]",
    canvasShadow: "shadow-[0_8px_30px_rgba(0,0,0,0.45)]",
    inputBg: "bg-[#252522]",
  },
};

export function ReaderView({
  book,
  pdfBytes,
  bookmarks,
  summaries,
  onBackToLibrary,
  onUpdatePage,
  onEditJilid,
  onSaveBookmark,
  onDeleteBookmark,
  onSaveSummary,
  onDeleteSummary,
}: ReaderViewProps) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(book.currentPage || 1);
  const [pageInput, setPageInput] = useState(String(book.currentPage || 1));
  const [scrollJumpTick, setScrollJumpTick] = useState(0);
  const [viewMode, setViewMode] = useState<ReaderViewMode>("pdf-page");
  const [theme, setTheme] = useState<ReaderTheme>("paper");
  const [zoom, setZoom] = useState(1.15);
  const [kindleFontSize, setKindleFontSize] = useState(18);

  const [toc, setToc] = useState<TocEntry[]>([]);
  const [showLeftDrawer, setShowLeftDrawer] = useState(false);
  const [leftTab, setLeftTab] = useState<"bookmarks" | "toc">("bookmarks");
  const [bookmarkLabelInput, setBookmarkLabelInput] = useState("");

  const [showSummaryPanel, setShowSummaryPanel] = useState(false);
  const [summaryTab, setSummaryTab] = useState<"compose" | "history">(
    "compose"
  );

  // Kindle Reflow text state
  const [reflowText, setReflowText] = useState<string>("");
  const [isExtractingText, setIsExtractingText] = useState(false);

  // Single-page PDF canvas ref & render task
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  // Summary compose form state
  const [editingSummaryId, setEditingSummaryId] = useState<string | null>(null);
  const [scopeMode, setScopeMode] = useState<"current" | "range">("current");
  const [rangeStart, setRangeStart] = useState(book.currentPage || 1);
  const [rangeEnd, setRangeEnd] = useState(
    Math.min(book.totalPages, (book.currentPage || 1) + 2)
  );
  const [focusPrompt, setFocusPrompt] = useState("");
  const [sumTitle, setSumTitle] = useState("");
  const [sumThesis, setSumThesis] = useState("");
  const [sumPointsText, setSumPointsText] = useState("");
  const [sumTakeaway, setSumTakeaway] = useState("");
  const [sumRawNotes, setSumRawNotes] = useState("");
  const [sumSource, setSumSource] = useState<"manual" | "ai">("manual");
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarySuccess, setSummarySuccess] = useState<string | null>(null);
  const [copiedSummaryId, setCopiedSummaryId] = useState<string | null>(null);

  const t = THEME_STYLES[theme];

  // Sync incoming book page changes (e.g., opening from a bookmark/summary jump)
  useEffect(() => {
    const safe = Math.max(1, Math.min(book.currentPage || 1, book.totalPages));
    setCurrentPage(safe);
    setPageInput(String(safe));
    setRangeStart(safe);
    setRangeEnd(Math.min(book.totalPages, safe + 2));
  }, [book.id, book.currentPage, book.totalPages]);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    setIsLoadingPdf(true);
    setPdfError(null);

    loadPdfDocument(pdfBytes)
      .then(async (doc) => {
        if (cancelled) {
          await destroyPdfDocument(doc);
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        const outline = await extractOutline(doc);
        if (!cancelled) setToc(outline);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setPdfError("Gagal memuat isi PDF. Coba tutup lalu buka ulang buku.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingPdf(false);
      });

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void destroyPdfDocument(loadedDoc);
      }
    };
  }, [pdfBytes]);

  const goToPage = useCallback(
    (target: number) => {
      const total = pdfDoc?.numPages || book.totalPages || 1;
      const clamped = Math.max(1, Math.min(target, total));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      setScrollJumpTick((n) => n + 1);
      onUpdatePage(book.id, clamped);
    },
    [pdfDoc, book.id, book.totalPages, onUpdatePage]
  );

  // Keyboard navigation in reader
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (viewMode === "pdf-scroll") return;

      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentPage, goToPage, viewMode]);

  // Render single PDF page onto canvas
  useEffect(() => {
    if (!pdfDoc || viewMode !== "pdf-page") return;
    const canvas = singleCanvasRef.current;
    if (!canvas) return;

    let cancelled = false;

    const render = async () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }

      try {
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });
        const outputViewport = page.getViewport({ scale: zoom * dpr });

        canvas.width = Math.floor(outputViewport.width);
        canvas.height = Math.floor(outputViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({
          canvasContext: ctx,
          viewport: outputViewport,
          canvas,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name;
        if (errName !== "RenderingCancelledException") {
          console.error(err);
        }
      }
    };

    void render();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, currentPage, zoom, viewMode]);

  // Extract page text for Kindle Reflow mode
  useEffect(() => {
    if (!pdfDoc || viewMode !== "kindle-text") return;
    let cancelled = false;
    setIsExtractingText(true);

    extractPageText(pdfDoc, currentPage)
      .then((text) => {
        if (!cancelled) setReflowText(text);
      })
      .catch(() => {
        if (!cancelled) setReflowText("");
      })
      .finally(() => {
        if (!cancelled) setIsExtractingText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, viewMode]);

  const bookBookmarks = useMemo(
    () =>
      bookmarks
        .filter((bm) => bm.bookId === book.id)
        .sort((a, b) => a.page - b.page),
    [bookmarks, book.id]
  );

  const currentBookmark = useMemo(
    () => bookBookmarks.find((bm) => bm.page === currentPage),
    [bookBookmarks, currentPage]
  );

  const bookSummaries = useMemo(
    () =>
      summaries
        .filter((s) => s.bookId === book.id)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [summaries, book.id]
  );

  const totalPages = pdfDoc?.numPages || book.totalPages || 1;
  const progressPct = Math.min(
    100,
    Math.max(1, Math.round((currentPage / totalPages) * 100))
  );

  const handleToggleBookmark = async () => {
    if (currentBookmark) {
      await onDeleteBookmark(currentBookmark.id);
      return;
    }
    const label =
      bookmarkLabelInput.trim() || `Penanda Halaman ${currentPage}`;
    await onSaveBookmark({
      id: crypto.randomUUID(),
      bookId: book.id,
      page: currentPage,
      label,
      createdAt: Date.now(),
    });
    setBookmarkLabelInput("");
  };

  const handleGenerateAiSummary = async () => {
    if (!pdfDoc) return;
    setSummaryError(null);
    setSummarySuccess(null);
    setIsGeneratingAi(true);

    try {
      const start =
        scopeMode === "current"
          ? currentPage
          : Math.max(1, Math.min(rangeStart, totalPages));
      const end =
        scopeMode === "current"
          ? currentPage
          : Math.max(start, Math.min(rangeEnd, Math.min(totalPages, start + 14)));

      const extracted = await extractPagesTextRange(pdfDoc, start, end);
      const pageRangeLabel =
        start === end ? `Halaman ${start}` : `Halaman ${start}–${end}`;

      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookTitle: book.title,
          jilid: book.jilid,
          pageRangeLabel,
          text: extracted,
          focusInstruction: focusPrompt.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Gagal membuat ringkasan otomatis.");
      }

      setSumTitle(data.summaryTitle || `Ringkasan ${pageRangeLabel}`);
      setSumThesis(data.coreThesis || "");
      setSumPointsText(
        Array.isArray(data.keyPoints) ? data.keyPoints.join("\n") : ""
      );
      setSumTakeaway(data.takeaway || "");
      setSumSource("ai");
      setSummarySuccess(
        "Ringkasan berhasil disusun. Anda dapat menyuntingnya sebelum menyimpan."
      );
    } catch (err: unknown) {
      setSummaryError(
        (err as Error)?.message || "Terjadi kendala saat meringkas halaman."
      );
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const resetComposeForm = () => {
    setEditingSummaryId(null);
    setSumTitle("");
    setSumThesis("");
    setSumPointsText("");
    setSumTakeaway("");
    setSumRawNotes("");
    setSumSource("manual");
    setSummaryError(null);
  };

  const handleSaveSummarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSummaryError(null);
    setSummarySuccess(null);

    const start =
      scopeMode === "current"
        ? currentPage
        : Math.max(1, Math.min(rangeStart, totalPages));
    const end =
      scopeMode === "current"
        ? currentPage
        : Math.max(start, Math.min(rangeEnd, totalPages));

    const cleanPoints = sumPointsText
      .split("\n")
      .map((l) => l.replace(/^[-•*]\s*/, "").trim())
      .filter(Boolean);

    if (
      !sumTitle.trim() &&
      !sumThesis.trim() &&
      cleanPoints.length === 0 &&
      !sumRawNotes.trim()
    ) {
      setSummaryError(
        "Isi minimal judul, intisari, poin penting, atau catatan pribadi sebelum menyimpan."
      );
      return;
    }

    setIsSavingSummary(true);
    try {
      const now = Date.now();
      const pageLabel =
        start === end ? `Halaman ${start}` : `Halaman ${start}–${end}`;

      await onSaveSummary({
        id: editingSummaryId || crypto.randomUUID(),
        bookId: book.id,
        jilidSnapshot: book.jilid,
        pageStart: start,
        pageEnd: end,
        title: sumTitle.trim() || `Catatan ${pageLabel}`,
        coreThesis: sumThesis.trim(),
        keyPoints: cleanPoints,
        takeaway: sumTakeaway.trim(),
        rawNotes: sumRawNotes.trim(),
        source: sumSource,
        createdAt: now,
        updatedAt: now,
      });

      resetComposeForm();
      setSummarySuccess("Ringkasan tersimpan ke buku ini.");
      setSummaryTab("history");
    } finally {
      setIsSavingSummary(false);
    }
  };

  const handleEditExistingSummary = (note: SummaryNote) => {
    setEditingSummaryId(note.id);
    if (note.pageStart === note.pageEnd) {
      setScopeMode("current");
    } else {
      setScopeMode("range");
      setRangeStart(note.pageStart);
      setRangeEnd(note.pageEnd);
    }
    setSumTitle(note.title);
    setSumThesis(note.coreThesis);
    setSumPointsText(note.keyPoints.join("\n"));
    setSumTakeaway(note.takeaway);
    setSumRawNotes(note.rawNotes);
    setSumSource(note.source);
    setSummaryError(null);
    setSummarySuccess(null);
    setSummaryTab("compose");
  };

  const handleCopyNote = async (note: SummaryNote) => {
    const text = [
      `${note.title} (${book.title} · ${note.jilidSnapshot || book.jilid} · Hal. ${note.pageStart}${note.pageEnd > note.pageStart ? `–${note.pageEnd}` : ""})`,
      note.coreThesis,
      note.keyPoints.map((p) => `- ${p}`).join("\n"),
      note.takeaway ? `Kesimpulan: ${note.takeaway}` : "",
      note.rawNotes,
    ]
      .filter(Boolean)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummaryId(note.id);
      setTimeout(() => setCopiedSummaryId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={`flex h-[calc(100vh-65px)] flex-col overflow-hidden transition-colors duration-200 ${t.shellBg} ${t.text}`}
    >
      {/* Top Reader Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 ${t.surfaceBg} ${t.border}`}
      >
        {/* Left: Back + Title + Jilid */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${t.border} hover:opacity-80`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Rak Buku</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-editorial text-sm font-semibold truncate max-w-[200px] sm:max-w-[300px]">
                {book.title}
              </h1>
              <button
                type="button"
                onClick={() => onEditJilid(book)}
                className={`text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer ${t.muted}`}
              >
                {book.jilid}
              </button>
            </div>
          </div>
        </div>

        {/* Center: View Mode & Theme Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View mode */}
          <div
            role="group"
            aria-label="Mode tampilan baca"
            className={`inline-flex items-center rounded-lg p-0.5 ${t.inputBg} border ${t.border}`}
          >
            {(
              [
                { id: "pdf-page", label: "Halaman" },
                { id: "pdf-scroll", label: "Gulir" },
                { id: "kindle-text", label: "Teks Kindle" },
              ] as Array<{ id: ReaderViewMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === m.id
                    ? `${t.surfaceBg} shadow-xs font-semibold`
                    : `${t.muted} hover:opacity-80`
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Paper Themes */}
          <div
            role="group"
            aria-label="Tema kertas baca"
            className={`inline-flex items-center rounded-lg p-0.5 ${t.inputBg} border ${t.border}`}
          >
            {(
              [
                { id: "white", label: "Terang" },
                { id: "paper", label: "Kertas" },
                { id: "night", label: "Malam" },
              ] as Array<{ id: ReaderTheme; label: string }>
            ).map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() => setTheme(th.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  theme === th.id
                    ? `${t.surfaceBg} shadow-xs font-semibold`
                    : `${t.muted} hover:opacity-80`
                }`}
              >
                {th.label}
              </button>
            ))}
          </div>

          {/* Zoom or Font Size */}
          {viewMode === "kindle-text" ? (
            <div
              className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-xs ${t.border}`}
            >
              <button
                type="button"
                onClick={() =>
                  setKindleFontSize((s) => Math.max(14, s - 2))
                }
                aria-label="Perkecil ukuran huruf"
                className="px-1.5 font-semibold hover:opacity-75 cursor-pointer"
              >
                A-
              </button>
              <span className="font-mono-num px-1 text-[11px]">
                {kindleFontSize}px
              </span>
              <button
                type="button"
                onClick={() =>
                  setKindleFontSize((s) => Math.min(28, s + 2))
                }
                aria-label="Perbesar ukuran huruf"
                className="px-1.5 font-semibold hover:opacity-75 cursor-pointer"
              >
                A+
              </button>
            </div>
          ) : (
            <div
              className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-1 text-xs ${t.border}`}
            >
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))
                }
                aria-label="Perkecil tampilan PDF"
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-num px-1 text-[11px]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))
                }
                aria-label="Perbesar tampilan PDF"
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Bookmark, TOC/Bookmarks Drawer, Summary Panel */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            title={
              currentBookmark
                ? "Hapus penanda di halaman ini"
                : "Tandai halaman ini"
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              currentBookmark
                ? "border-[#BE123C] bg-[#BE123C] text-white"
                : `${t.border} hover:opacity-80`
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${currentBookmark ? "fill-current" : ""}`}
            />
            <span>{currentBookmark ? "Ditandai" : "Tandai"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLeftDrawer((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showLeftDrawer
                ? "border-[#18181B] bg-[#18181B] text-white"
                : `${t.border} hover:opacity-80`
            }`}
          >
            <List className="h-3.5 w-3.5" />
            <span>Penanda ({bookBookmarks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSummaryPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showSummaryPanel
                ? "border-[#BE123C] bg-[#BE123C] text-white"
                : `${t.border} hover:opacity-80`
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Ringkasan ({bookSummaries.length})</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Left Collapsible Drawer: Bookmarks & Table of Contents */}
        {showLeftDrawer && (
          <aside
            className={`w-72 shrink-0 flex flex-col border-r ${t.surfaceBg} ${t.border} overflow-hidden`}
          >
            <div className={`flex items-center justify-between border-b px-4 py-3 ${t.border}`}>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLeftTab("bookmarks")}
                  className={`pb-0.5 cursor-pointer ${
                    leftTab === "bookmarks"
                      ? "border-b-2 border-[#BE123C]"
                      : t.muted
                  }`}
                >
                  Penanda Halaman
                </button>
                <span className={t.muted}>/</span>
                <button
                  type="button"
                  onClick={() => setLeftTab("toc")}
                  className={`pb-0.5 cursor-pointer ${
                    leftTab === "toc"
                      ? "border-b-2 border-[#BE123C]"
                      : t.muted
                  }`}
                >
                  Daftar Isi
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowLeftDrawer(false)}
                aria-label="Tutup panel penanda"
                className={`p-1 rounded hover:opacity-75 cursor-pointer ${t.muted}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {leftTab === "bookmarks" ? (
                <>
                  {/* Automatic last-read progress tracker + custom bookmark note */}
                  <div className={`rounded-lg border p-3 space-y-2 ${t.border} ${t.inputBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        Penanda Otomatis:{" "}
                        <span className="font-mono-num text-[#BE123C]">
                          Hal. {currentPage}
                        </span>{" "}
                        / <span className="font-mono-num">{totalPages}</span>
                      </p>
                      <span className={`text-[11px] ${t.muted}`}>
                        Tersimpan
                      </span>
                    </div>
                    <input
                      type="text"
                      value={bookmarkLabelInput}
                      onChange={(e) => setBookmarkLabelInput(e.target.value)}
                      placeholder="Catatan penanda (opsional)..."
                      className={`w-full rounded border px-2.5 py-1.5 text-xs focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark()}
                      className="w-full rounded-md bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#27272A] cursor-pointer"
                    >
                      {currentBookmark
                        ? `Hapus Penanda Hal. ${currentPage}`
                        : `Simpan Penanda Hal. ${currentPage}`}
                    </button>
                  </div>

                  {bookBookmarks.length === 0 ? (
                    <p className={`text-xs leading-relaxed ${t.muted}`}>
                      Belum ada penanda khusus. Progres halaman terakhir Anda (
                      <span className="font-mono-num">Hal. {currentPage}</span>)
                      tetap tersimpan otomatis.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {bookBookmarks.map((bm) => (
                        <li
                          key={bm.id}
                          className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 ${t.border} ${
                            bm.page === currentPage ? t.inputBg : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => goToPage(bm.page)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <span className="font-mono-num block text-xs font-semibold text-[#BE123C]">
                              Halaman {bm.page}
                            </span>
                            <span className="block text-xs truncate mt-0.5">
                              {bm.label}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteBookmark(bm.id)}
                            aria-label="Hapus penanda"
                            className={`p-1 hover:text-[#BE123C] cursor-pointer ${t.muted}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : toc.length === 0 ? (
                <p className={`text-xs leading-relaxed ${t.muted}`}>
                  Berkas PDF ini tidak menyertakan daftar isi bawaan. Gunakan
                  penggeser halaman di bawah atau simpan penanda halaman Anda
                  sendiri.
                </p>
              ) : (
                <ul className="space-y-1">
                  {toc.map((entry, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => goToPage(entry.page)}
                        style={{ paddingLeft: `${8 + entry.level * 12}px` }}
                        className={`flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2 text-left text-xs transition-colors hover:opacity-80 cursor-pointer ${
                          currentPage === entry.page
                            ? "font-semibold text-[#BE123C]"
                            : ""
                        }`}
                      >
                        <span className="truncate">{entry.title}</span>
                        <span className={`font-mono-num shrink-0 ${t.muted}`}>
                          {entry.page}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}

        {/* Center Reading Canvas */}
        <main className="relative flex-1 overflow-auto flex flex-col items-center">
          {isLoadingPdf ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-[#BE123C]" />
              <span>Membuka halaman buku PDF...</span>
            </div>
          ) : pdfError ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-5 text-sm text-[#9F1239]">
                {pdfError}
              </div>
            </div>
          ) : viewMode === "pdf-page" ? (
            <div className="relative flex w-full flex-1 items-start justify-center px-4 py-8 sm:px-14">
              {/* Previous page button */}
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                aria-label="Halaman sebelumnya"
                className={`sticky top-1/2 -translate-y-1/2 mr-2 hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-opacity disabled:opacity-20 cursor-pointer ${t.surfaceBg} ${t.border}`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div className={`relative overflow-hidden rounded-sm ${t.canvasShadow}`}>
                <canvas ref={singleCanvasRef} className="block max-w-full" />
                {currentBookmark && (
                  <div
                    aria-hidden="true"
                    className="absolute right-6 top-0 h-10 w-5 bg-[#BE123C] shadow-sm"
                    style={{
                      clipPath:
                        "polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)",
                    }}
                  />
                )}
              </div>

              {/* Next page button */}
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => goToPage(currentPage + 1)}
                aria-label="Halaman berikutnya"
                className={`sticky top-1/2 -translate-y-1/2 ml-2 hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-opacity disabled:opacity-20 cursor-pointer ${t.surfaceBg} ${t.border}`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          ) : viewMode === "pdf-scroll" && pdfDoc ? (
            <ScrollPdfViewer
              pdfDoc={pdfDoc}
              zoom={zoom}
              currentPage={currentPage}
              jumpTick={scrollJumpTick}
              onVisiblePageChange={(p) => {
                setCurrentPage(p);
                setPageInput(String(p));
                onUpdatePage(book.id, p);
              }}
              canvasShadow={t.canvasShadow}
            />
          ) : (
            /* Kindle Text Reflow View */
            <div className="w-full max-w-[740px] px-6 py-10">
              <div
                className={`rounded-xl border p-8 sm:p-12 ${t.surfaceBg} ${t.border} ${t.canvasShadow}`}
              >
                <div
                  className={`mb-6 flex items-center justify-between border-b pb-3 text-xs ${t.border} ${t.muted}`}
                >
                  <span>
                    {book.title} · {book.jilid}
                  </span>
                  <span className="font-mono-num">
                    Halaman {currentPage} / {totalPages}
                  </span>
                </div>

                {isExtractingText ? (
                  <div className="flex items-center gap-2 py-12 text-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-[#BE123C]" />
                    <span>Menyusun teks halaman...</span>
                  </div>
                ) : reflowText ? (
                  <div
                    className="font-editorial whitespace-pre-wrap leading-[1.8] tracking-[0.005em]"
                    style={{ fontSize: `${kindleFontSize}px` }}
                  >
                    {reflowText}
                  </div>
                ) : (
                  <div className="py-10 text-center space-y-3">
                    <p className={`text-sm ${t.muted}`}>
                      Halaman ini tidak memiliki lapisan teks yang dapat
                      diekstrak (kemungkinan berupa gambar atau hasil pindaian).
                    </p>
                    <button
                      type="button"
                      onClick={() => setViewMode("pdf-page")}
                      className="rounded-lg bg-[#18181B] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                    >
                      Lihat sebagai Halaman PDF Asli
                    </button>
                  </div>
                )}

                <div
                  className={`mt-10 flex items-center justify-between border-t pt-5 ${t.border}`}
                >
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium disabled:opacity-30 cursor-pointer ${t.border}`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium disabled:opacity-30 cursor-pointer ${t.border}`}
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Right Collapsible Panel: Summary Studio */}
        {showSummaryPanel && (
          <aside
            className={`w-full sm:w-[400px] shrink-0 flex flex-col border-l ${t.surfaceBg} ${t.border} overflow-hidden`}
          >
            <div
              className={`flex items-center justify-between border-b px-4 py-3 ${t.border}`}
            >
              <div className="flex items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSummaryTab("compose")}
                  className={`pb-0.5 cursor-pointer ${
                    summaryTab === "compose"
                      ? "border-b-2 border-[#BE123C]"
                      : t.muted
                  }`}
                >
                  {editingSummaryId ? "Sunting Ringkasan" : "Buat Ringkasan"}
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryTab("history")}
                  className={`pb-0.5 cursor-pointer ${
                    summaryTab === "history"
                      ? "border-b-2 border-[#BE123C]"
                      : t.muted
                  }`}
                >
                  Tersimpan ({bookSummaries.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowSummaryPanel(false)}
                aria-label="Tutup panel ringkasan"
                className={`p-1 rounded hover:opacity-75 cursor-pointer ${t.muted}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {summaryTab === "compose" ? (
                <form
                  onSubmit={handleSaveSummarySubmit}
                  className="space-y-4 text-xs"
                >
                  {/* Scope Selection */}
                  <div className={`rounded-lg border p-3 space-y-2.5 ${t.border} ${t.inputBg}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Cakupan Halaman</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setScopeMode("current")}
                          className={`rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                            scopeMode === "current"
                              ? "bg-[#18181B] text-white"
                              : t.muted
                          }`}
                        >
                          Hal. {currentPage}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScopeMode("range");
                            setRangeStart(currentPage);
                            setRangeEnd(
                              Math.min(totalPages, currentPage + 3)
                            );
                          }}
                          className={`rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                            scopeMode === "range"
                              ? "bg-[#18181B] text-white"
                              : t.muted
                          }`}
                        >
                          Rentang Hal.
                        </button>
                      </div>
                    </div>

                    {scopeMode === "range" && (
                      <div className="flex items-center gap-2">
                        <label className={t.muted}>Dari</label>
                        <input
                          type="number"
                          min={1}
                          max={totalPages}
                          value={rangeStart}
                          onChange={(e) =>
                            setRangeStart(
                              Math.max(
                                1,
                                Math.min(totalPages, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className={`font-mono-num w-16 rounded border px-2 py-1 text-center ${t.surfaceBg} ${t.border}`}
                        />
                        <label className={t.muted}>s/d</label>
                        <input
                          type="number"
                          min={rangeStart}
                          max={totalPages}
                          value={rangeEnd}
                          onChange={(e) =>
                            setRangeEnd(
                              Math.max(
                                rangeStart,
                                Math.min(
                                  totalPages,
                                  Number(e.target.value) || rangeStart
                                )
                              )
                            )
                          }
                          className={`font-mono-num w-16 rounded border px-2 py-1 text-center ${t.surfaceBg} ${t.border}`}
                        />
                      </div>
                    )}

                    <input
                      type="text"
                      value={focusPrompt}
                      onChange={(e) => setFocusPrompt(e.target.value)}
                      placeholder="Fokus ringkasan AI (opsional, mis. poin praktis)"
                      className={`w-full rounded border px-2.5 py-1.5 text-xs focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />

                    <button
                      type="button"
                      disabled={isGeneratingAi || !pdfDoc}
                      onClick={() => void handleGenerateAiSummary()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#BE123C] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9F1239] disabled:opacity-50 cursor-pointer"
                    >
                      {isGeneratingAi ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Sedang Meringkas Halaman...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            Ringkas Otomatis{" "}
                            {scopeMode === "current"
                              ? `(Hal. ${currentPage})`
                              : `(Hal. ${rangeStart}–${rangeEnd})`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {summaryError && (
                    <div className="flex items-start gap-2 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] p-2.5 text-xs text-[#9F1239]">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{summaryError}</span>
                    </div>
                  )}

                  {summarySuccess && (
                    <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
                      <Check className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{summarySuccess}</span>
                    </div>
                  )}

                  {/* Editable summary fields */}
                  <div>
                    <label className={`block font-medium mb-1 ${t.muted}`}>
                      Judul Ringkasan
                    </label>
                    <input
                      type="text"
                      value={sumTitle}
                      onChange={(e) => setSumTitle(e.target.value)}
                      placeholder="mis. Bab 2: Disiplin Penanda Halaman"
                      className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-medium mb-1 ${t.muted}`}>
                      Intisari Utama
                    </label>
                    <textarea
                      rows={3}
                      value={sumThesis}
                      onChange={(e) => setSumThesis(e.target.value)}
                      placeholder="Tuliskan gagasan pokok dari halaman yang dibaca..."
                      className={`w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-medium mb-1 ${t.muted}`}>
                      Poin-Poin Penting (satu poin per baris)
                    </label>
                    <textarea
                      rows={4}
                      value={sumPointsText}
                      onChange={(e) => setSumPointsText(e.target.value)}
                      placeholder="Poin pertama&#10;Poin kedua&#10;Poin ketiga"
                      className={`w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-medium mb-1 ${t.muted}`}>
                      Kesimpulan / Konsep Kunci
                    </label>
                    <textarea
                      rows={2}
                      value={sumTakeaway}
                      onChange={(e) => setSumTakeaway(e.target.value)}
                      placeholder="Satu kesimpulan yang ingin diingat..."
                      className={`w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-medium mb-1 ${t.muted}`}>
                      Catatan Pribadi Tambahan
                    </label>
                    <textarea
                      rows={2}
                      value={sumRawNotes}
                      onChange={(e) => setSumRawNotes(e.target.value)}
                      placeholder="Komentar pribadi, kutipan, atau pertanyaan..."
                      className={`w-full rounded-lg border px-3 py-2 text-xs leading-relaxed focus:outline-none ${t.surfaceBg} ${t.border}`}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {editingSummaryId && (
                      <button
                        type="button"
                        onClick={resetComposeForm}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${t.border}`}
                      >
                        Batal Sunting
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isSavingSummary}
                      className="flex-1 rounded-lg bg-[#18181B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingSummary
                        ? "Menyimpan..."
                        : editingSummaryId
                          ? "Perbarui Ringkasan"
                          : "Simpan Ringkasan"}
                    </button>
                  </div>
                </form>
              ) : bookSummaries.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className={`text-xs leading-relaxed ${t.muted}`}>
                    Belum ada ringkasan tersimpan untuk buku ini.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSummaryTab("compose")}
                    className="rounded-lg bg-[#18181B] px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    Buat Ringkasan Pertama
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bookSummaries.map((note) => (
                    <article
                      key={note.id}
                      className={`rounded-lg border p-3.5 space-y-2.5 ${t.border}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => goToPage(note.pageStart)}
                          className="font-mono-num font-semibold text-[#BE123C] hover:underline cursor-pointer"
                        >
                          {note.pageStart === note.pageEnd
                            ? `Hal. ${note.pageStart}`
                            : `Hal. ${note.pageStart}–${note.pageEnd}`}
                        </button>
                        <span className={t.muted}>
                          {note.source === "ai" ? "AI + Editor" : "Manual"}
                        </span>
                      </div>

                      <h3 className="font-editorial text-sm font-semibold">
                        {note.title}
                      </h3>

                      {note.coreThesis && (
                        <p className="text-xs leading-relaxed opacity-90">
                          {note.coreThesis}
                        </p>
                      )}

                      {note.keyPoints.length > 0 && (
                        <ul className="list-disc pl-4 space-y-1 text-xs opacity-85">
                          {note.keyPoints.map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                      )}

                      {note.takeaway && (
                        <p className={`rounded p-2 text-xs ${t.inputBg}`}>
                          {note.takeaway}
                        </p>
                      )}

                      <div
                        className={`flex items-center justify-end gap-2 border-t pt-2 ${t.border}`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleCopyNote(note)}
                          className={`inline-flex items-center gap-1 text-[11px] hover:opacity-80 cursor-pointer ${t.muted}`}
                        >
                          {copiedSummaryId === note.id ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedSummaryId === note.id ? "Disalin" : "Salin"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditExistingSummary(note)}
                          className={`inline-flex items-center gap-1 text-[11px] hover:opacity-80 cursor-pointer ${t.muted}`}
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Sunting</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteSummary(note.id)}
                          className={`inline-flex items-center gap-1 text-[11px] hover:text-[#BE123C] cursor-pointer ${t.muted}`}
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Kindle Progress Scrubber Bar */}
      <footer
        className={`flex items-center justify-between gap-4 border-t px-4 py-2 text-xs ${t.surfaceBg} ${t.border}`}
      >
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            aria-label="Halaman sebelumnya"
            className="rounded p-1 hover:opacity-75 disabled:opacity-25 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              goToPage(Number(pageInput) || currentPage);
            }}
            className="flex items-center gap-1.5"
          >
            <span className={t.muted}>Hal.</span>
            <input
              aria-label="Nomor halaman"
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => goToPage(Number(pageInput) || currentPage)}
              className={`font-mono-num w-14 rounded border px-1.5 py-0.5 text-center text-xs focus:outline-none ${t.inputBg} ${t.border}`}
            />
            <span className={`font-mono-num ${t.muted}`}>/ {totalPages}</span>
          </form>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => goToPage(currentPage + 1)}
            aria-label="Halaman berikutnya"
            className="rounded p-1 hover:opacity-75 disabled:opacity-25 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Scrubber */}
        <div className="relative flex-1 flex items-center max-w-2xl">
          <input
            aria-label="Geser posisi halaman"
            type="range"
            min={1}
            max={totalPages}
            value={currentPage}
            onChange={(e) => goToPage(Number(e.target.value))}
            className="w-full accent-[#BE123C] cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className={`hidden md:inline text-[11px] ${t.muted}`}>
            Progres tersimpan otomatis
          </span>
          <span className="font-mono-num font-semibold">{progressPct}%</span>
          <span className={`hidden sm:inline ${t.muted}`}>
            {book.jilid}
          </span>
        </div>
      </footer>
    </div>
  );
}

/* Lazy continuous scroll PDF canvas stack */
function ScrollPdfViewer({
  pdfDoc,
  zoom,
  currentPage,
  jumpTick,
  onVisiblePageChange,
  canvasShadow,
}: {
  pdfDoc: PDFDocumentProxy;
  zoom: number;
  currentPage: number;
  jumpTick: number;
  onVisiblePageChange: (page: number) => void;
  canvasShadow: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const didInitialScrollRef = useRef(false);

  const pages = useMemo(
    () => Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1),
    [pdfDoc.numPages]
  );

  // Scroll to initial currentPage once when switching to scroll mode
  useEffect(() => {
    if (didInitialScrollRef.current) return;
    const targetEl = pageRefs.current.get(currentPage);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "instant", block: "start" });
      didInitialScrollRef.current = true;
    }
  }, [currentPage]);

  // Also scroll when user clicks a bookmark, TOC, or page scrubber
  useEffect(() => {
    if (jumpTick === 0) return;
    const targetEl = pageRefs.current.get(currentPage);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [jumpTick, currentPage]);

  // Observe visible page to update reading progress automatically
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const p = Number((entry.target as HTMLElement).dataset.page);
            if (!Number.isNaN(p)) {
              bestRatio = entry.intersectionRatio;
              bestPage = p;
            }
          }
        }
        if (bestPage !== null) {
          onVisiblePageChange(bestPage);
        }
      },
      { root: root.parentElement, threshold: [0.35, 0.6] }
    );

    pageRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [pages, onVisiblePageChange]);

  return (
    <div ref={containerRef} className="w-full py-6 px-4 flex flex-col items-center gap-6">
      {pages.map((pageNum) => (
        <div
          key={pageNum}
          data-page={pageNum}
          ref={(el) => {
            if (el) pageRefs.current.set(pageNum, el);
            else pageRefs.current.delete(pageNum);
          }}
        >
          <ScrollPageCanvas
            pdfDoc={pdfDoc}
            pageNumber={pageNum}
            zoom={zoom}
            canvasShadow={canvasShadow}
          />
        </div>
      ))}
    </div>
  );
}

function ScrollPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
  canvasShadow,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  canvasShadow: string;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isVisible, setIsVisible] = useState(pageNumber <= 3);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
        }
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const draw = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });
        const outViewport = page.getViewport({ scale: zoom * dpr });

        canvas.width = Math.floor(outViewport.width);
        canvas.height = Math.floor(outViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvasContext: ctx,
          viewport: outViewport,
          canvas,
        });
        await renderTask.promise;
      } catch {
        // ignore cancel
      }
    };
    void draw();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [isVisible, pdfDoc, pageNumber, zoom]);

  return (
    <div ref={wrapperRef} className={`rounded-sm overflow-hidden bg-white ${canvasShadow}`}>
      <canvas ref={canvasRef} className="block min-h-[420px] max-w-full" />
    </div>
  );
}
