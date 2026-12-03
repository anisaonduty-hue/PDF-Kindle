import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface SummarizeBody {
  bookTitle?: string;
  jilid?: string;
  pageRangeLabel?: string;
  text?: string;
  focusInstruction?: string;
}

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.post("/api/summarize", async (req: Request, res: Response) => {
    try {
      const body = req.body as SummarizeBody;
      const rawText = typeof body.text === "string" ? body.text.trim() : "";

      if (!rawText || rawText.length < 20) {
        res.status(400).json({
          error:
            "Teks halaman PDF terlalu sedikit atau kosong (mungkin PDF berupa gambar hasil pindaian). Anda tetap dapat menulis ringkasan secara manual.",
        });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(500).json({
          error:
            "Kunci API Gemini belum tersedia di konfigurasi server. Periksa panel Settings > Secrets.",
        });
        return;
      }

      const bookTitle = (body.bookTitle || "Buku Tanpa Judul").slice(0, 160);
      const jilid = (body.jilid || "").slice(0, 80);
      const pageRangeLabel = (body.pageRangeLabel || "Halaman terpilih").slice(
        0,
        80
      );
      const focusInstruction = (body.focusInstruction || "").slice(0, 300);

      // Trim input to a clean budget so latency stays low
      const clippedText = rawText.slice(0, 36000);

      const prompt = [
        `Judul Buku: ${bookTitle}`,
        jilid ? `Jilid / Seri: ${jilid}` : "",
        `Bagian: ${pageRangeLabel}`,
        focusInstruction ? `Fokus Permintaan Pembaca: ${focusInstruction}` : "",
        "",
        "Teks Sumber dari PDF:",
        clippedText,
      ]
        .filter(Boolean)
        .join("\n");

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Anda adalah editor sastra dan asisten baca pribadi yang cermat. Buatlah ringkasan bacaan dalam Bahasa Indonesia yang jernih, terstruktur, dan akurat berdasarkan teks PDF yang diberikan. Jangan mengarang fakta di luar teks.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryTitle: {
                type: Type.STRING,
                description:
                  "Judul singkat dan deskriptif untuk ringkasan bagian ini (maksimal 10 kata).",
              },
              coreThesis: {
                type: Type.STRING,
                description:
                  "Paragraf intisari utama (2-4 kalimat) yang merangkum gagasan pokok bacaan.",
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  "3 sampai 6 poin penting yang mudah dipahami kembali nanti.",
              },
              takeaway: {
                type: Type.STRING,
                description:
                  "Satu catatan refleksi, kesimpulan praktis, atau konsep kunci dari bagian ini.",
              },
            },
            required: ["summaryTitle", "coreThesis", "keyPoints", "takeaway"],
          },
        },
      });

      const jsonText = (response.text || "").trim();
      if (!jsonText) {
        res.status(502).json({
          error: "Model tidak mengembalikan isi ringkasan. Silakan coba lagi.",
        });
        return;
      }

      const parsed = JSON.parse(jsonText);
      res.json({
        summaryTitle: parsed.summaryTitle || `Ringkasan ${pageRangeLabel}`,
        coreThesis: parsed.coreThesis || "",
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
        takeaway: parsed.takeaway || "",
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === "number" ? errObj.status : 500;
      const message =
        errObj?.message || "Terjadi kendala saat membuat ringkasan otomatis.";

      if (status === 403 || status === 400) {
        res.status(status).json({
          error: `Permintaan ke layanan ringkasan ditolak (${status}). Periksa API key di Settings > Secrets. Detail: ${message}`,
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error:
            "Batas kuota permintaan sementara tercapai. Tunggu sebentar lalu coba lagi.",
        });
        return;
      }
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Lembar server running at http://localhost:${PORT}`);
  });
}

startServer();
