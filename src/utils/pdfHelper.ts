import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { TocEntry } from "../types";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadPdfDocument(
  bytes: ArrayBuffer
): Promise<PDFDocumentProxy> {
  // Always clone bytes before passing to pdf.js worker so the stored ArrayBuffer never detaches
  const copy = new Uint8Array(bytes.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  return loadingTask.promise;
}

export async function destroyPdfDocument(
  pdfDoc: PDFDocumentProxy | null | undefined
): Promise<void> {
  if (!pdfDoc) return;
  try {
    await pdfDoc.cleanup();
    const maybeDestroy = (
      pdfDoc as unknown as { destroy?: () => Promise<void> }
    ).destroy;
    if (typeof maybeDestroy === "function") {
      await maybeDestroy.call(pdfDoc);
    }
  } catch {
    // ignore cleanup errors
  }
}

export async function extractPdfMetadata(
  pdfDoc: PDFDocumentProxy,
  fallbackTitle: string
): Promise<{ title: string; author: string; totalPages: number }> {
  let title = fallbackTitle.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
  let author = "Penulis Tidak Diketahui";

  try {
    const meta = await pdfDoc.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === "string" && info.Title.trim().length > 1) {
      title = info.Title.trim();
    }
    if (
      info &&
      typeof info.Author === "string" &&
      info.Author.trim().length > 1
    ) {
      author = info.Author.trim();
    }
  } catch {
    // Keep clean filename fallback
  }

  return {
    title: title || "Dokumen PDF",
    author,
    totalPages: pdfDoc.numPages,
  };
}

export async function renderCoverDataUrl(
  pdfDoc: PDFDocumentProxy,
  targetWidth = 360
): Promise<string | undefined> {
  try {
    const page = await pdfDoc.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const scale = targetWidth / viewport.width;
    const scaled = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(scaled.width);
    canvas.height = Math.round(scaled.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport: scaled,
      canvas,
    }).promise;

    return canvas.toDataURL("image/jpeg", 0.84);
  } catch {
    return undefined;
  }
}

interface PdfOutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items?: PdfOutlineNode[];
}

export async function extractOutline(
  pdfDoc: PDFDocumentProxy
): Promise<TocEntry[]> {
  try {
    const outline = (await pdfDoc.getOutline()) as PdfOutlineNode[] | null;
    if (!outline || outline.length === 0) return [];

    const results: TocEntry[] = [];

    const walk = async (nodes: PdfOutlineNode[], level: number) => {
      for (const node of nodes) {
        if (results.length >= 120) break;
        let pageNum = 1;
        try {
          let destArray: unknown[] | null = null;
          if (typeof node.dest === "string") {
            destArray = await pdfDoc.getDestination(node.dest);
          } else if (Array.isArray(node.dest)) {
            destArray = node.dest;
          }
          if (destArray && destArray[0]) {
            const pageIndex = await pdfDoc.getPageIndex(
              destArray[0] as Parameters<PDFDocumentProxy["getPageIndex"]>[0]
            );
            pageNum = pageIndex + 1;
          }
        } catch {
          pageNum = 1;
        }
        if (node.title?.trim()) {
          results.push({
            title: node.title.trim(),
            page: pageNum,
            level,
          });
        }
        if (node.items && node.items.length > 0) {
          await walk(node.items, level + 1);
        }
      }
    };

    await walk(outline, 0);
    return results;
  } catch {
    return [];
  }
}

export async function extractPageText(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<string> {
  const safePage = Math.max(1, Math.min(pageNumber, pdfDoc.numPages));
  const page = await pdfDoc.getPage(safePage);
  const content = await page.getTextContent();

  const lines: string[] = [];
  let currentLine = "";
  let lastY: number | null = null;

  for (const item of content.items) {
    if (!("str" in item)) continue;
    const str = item.str;
    const y = Array.isArray(item.transform) ? item.transform[5] : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      // Large vertical gap indicates a new paragraph
      if (Math.abs(y - lastY) > 18) {
        lines.push("");
      }
      currentLine = str;
    } else {
      currentLine += (currentLine && str && !currentLine.endsWith(" ") ? " " : "") + str;
    }
    if (y !== null) lastY = y;
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPagesTextRange(
  pdfDoc: PDFDocumentProxy,
  startPage: number,
  endPage: number
): Promise<string> {
  const start = Math.max(1, Math.min(startPage, pdfDoc.numPages));
  const end = Math.max(start, Math.min(endPage, pdfDoc.numPages));
  const chunks: string[] = [];

  for (let p = start; p <= end; p++) {
    const text = await extractPageText(pdfDoc, p);
    if (text) {
      chunks.push(`--- Halaman ${p} ---\n${text}`);
    }
  }

  return chunks.join("\n\n");
}

function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Generates a valid multi-page Indonesian sample PDF in pure TypeScript
 * so first-time users can immediately experience Kindle-style page reading,
 * bookmarking, text reflow, and AI summarization before uploading their own PDFs.
 */
export function createSamplePdfBytes(): ArrayBuffer {
  const pagesContent: Array<{ heading: string; paragraphs: string[] }> = [
    {
      heading: "SENI MEMBACA MENDALAM",
      paragraphs: [
        "Jilid I: Merawat Fokus dan Mengikat Makna di Era Digital",
        "Panduan ringkas untuk membaca buku digital dengan ketenangan kertas cetak, menandai batas bacaan, dan menyaring gagasan menjadi ringkasan abadi.",
        "Oleh Pustaka Lembar",
      ],
    },
    {
      heading: "Bab 1: Mengapa Kita Kehilangan Kedalaman",
      paragraphs: [
        "Membaca di layar sering kali terasa tergesa-gesa. Notifikasi, tautan, dan guliran tanpa batas membuat mata melompat dari satu kalimat ke kalimat berikutnya tanpa sempat mencerna gagasan penulis.",
        "Pendekatan membaca ala e-reader kertas mengembalikan ritme tersebut. Satu halaman tampil utuh dalam satu bingkai tenang, memberi ruang bagi pikiran untuk berhenti sejenak dan merenung.",
        "Ketika kecepatan melambat, daya ingat justru menguat. Setiap halaman menjadi tempat persinggahan yang jelas, bukan arus informasi yang cepat menguap.",
      ],
    },
    {
      heading: "Bab 2: Disiplin Memberi Penanda dan Jilid",
      paragraphs: [
        "Pembaca yang tekun selalu tahu persis di halaman mana ia berhenti. Pita pembatas buku fisik memiliki fungsi psikologis yang kuat: ia menjaga kesinambungan antara sesi baca kemarin dan hari ini.",
        "Mengelompokkan bacaan ke dalam jilid atau seri membantu pikiran memetakan perjalanan belajar. Jilid pertama membangun fondasi istilah, sedangkan jilid berikutnya memperdalam penerapan.",
        "Dengan mencatat batas halaman terakhir secara disiplin, Anda tidak lagi membuang waktu mencari bagian yang sempat tertinggal.",
      ],
    },
    {
      heading: "Bab 3: Menulis Ringkasan sebagai Uji Pemahaman",
      paragraphs: [
        "Membaca tanpa merangkum ibarat mengisi keranjang berlubang. Gagasan terasa masuk akal saat mata menatap halaman, namun memudar beberapa hari kemudian.",
        "Ringkasan terbaik bukanlah salinan ulang kalimat penulis, melainkan perasan inti sari dalam bahasa Anda sendiri. Tanyakan dua hal setelah menyelesaikan satu bab: apa argumen utamanya, dan apa satu hal yang bisa diterapkan?",
        "Gabungkan catatan manual Anda dengan ringkasan berbantuan kecerdasan buatan untuk memeriksa apakah ada poin kunci dari halaman tersebut yang terlewat.",
      ],
    },
    {
      heading: "Bab 4: Membangun Kebiasaan Baca 20 Menit",
      paragraphs: [
        "Konsistensi jauh lebih menentukan daripada durasi maraton sekali sebulan. Dua puluh menit sebelum tidur atau pada pagi hari cukup untuk menamatkan dua puluh buku tebal dalam setahun.",
        "Siapkan satu buku aktif di rak utama, tentukan target halaman harian, dan tutup setiap sesi dengan satu paragraf ringkasan singkat.",
        "Dari lembar demi lembar yang terkumpul, perpustakaan pribadi Anda perlahan berubah menjadi arsip pengetahuan yang hidup.",
      ],
    },
  ];

  const objects: string[] = [];
  const addObject = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
  addObject("<< /Type /Catalog /Pages 2 0 R >>");
  addObject(""); // Placeholder for /Pages
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  const pageObjNums: number[] = [];

  const wrapText = (line: string, maxChars: number): string[] => {
    const words = line.split(" ");
    const out: string[] = [];
    let current = "";
    for (const w of words) {
      if ((current + " " + w).trim().length > maxChars) {
        if (current) out.push(current);
        current = w;
      } else {
        current = (current + " " + w).trim();
      }
    }
    if (current) out.push(current);
    return out;
  };

  pagesContent.forEach((p, idx) => {
    const streamLines: string[] = ["BT"];
    let y = 735;

    // Header page number
    streamLines.push(`/F1 9 Tf 68 785 Td (Pustaka Lembar - Halaman ${idx + 1} dari ${pagesContent.length}) Tj`);
    streamLines.push("ET BT");

    // Heading
    streamLines.push(`/F2 17 Tf 68 ${y} Td (${escapePdfText(p.heading)}) Tj`);
    y -= 36;

    // Body paragraphs
    for (const para of p.paragraphs) {
      const wrapped = wrapText(para, 66);
      for (const wLine of wrapped) {
        streamLines.push(`ET BT /F1 12 Tf 68 ${y} Td (${escapePdfText(wLine)}) Tj`);
        y -= 19;
      }
      y -= 12;
    }

    streamLines.push("ET");
    const streamStr = streamLines.join("\n");
    const contentId = addObject(
      `<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream`
    );
    const pageId = addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageObjNums.push(pageId);
  });

  objects[1] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  objects.forEach((objBody, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objBody}\nendobj\n`;
  });

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const encoder = new TextEncoder();
  return encoder.encode(pdf).buffer;
}
