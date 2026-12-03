export type ReaderTheme = "paper" | "white" | "night";

export type ReaderViewMode = "pdf-page" | "pdf-scroll" | "kindle-text";

export type ReadingStatus = "unread" | "reading" | "finished";

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  jilid: string;
  seriesName: string;
  totalPages: number;
  currentPage: number;
  lastReadAt: number;
  addedAt: number;
  fileSize: number;
  fileName: string;
  coverDataUrl?: string;
  readingStatus: ReadingStatus;
  isSample?: boolean;
}

export interface BookWithBinary extends BookRecord {
  pdfBytes: ArrayBuffer;
}

export interface BookmarkItem {
  id: string;
  bookId: string;
  page: number;
  label: string;
  excerpt?: string;
  createdAt: number;
}

export interface SummaryNote {
  id: string;
  bookId: string;
  jilidSnapshot?: string;
  pageStart: number;
  pageEnd: number;
  title: string;
  coreThesis: string;
  keyPoints: string[];
  takeaway: string;
  rawNotes: string;
  source: "manual" | "ai";
  createdAt: number;
  updatedAt: number;
}

export interface TocEntry {
  title: string;
  page: number;
  level: number;
}

export type AppTab = "library" | "reader" | "summaries" | "jilid";
