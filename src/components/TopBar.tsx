import { Plus } from "lucide-react";
import type { AppTab } from "../types";

interface TopBarProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  onOpenUpload: () => void;
  hasActiveBook: boolean;
}

export function TopBar({
  activeTab,
  onNavigate,
  onOpenUpload,
  hasActiveBook,
}: TopBarProps) {
  const navItems: Array<{ id: AppTab; label: string; disabled?: boolean }> = [
    { id: "library", label: "Rak Buku" },
    { id: "reader", label: "Sedang Dibaca", disabled: !hasActiveBook },
    { id: "jilid", label: "Daftar Jilid" },
    { id: "summaries", label: "Ringkasan" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E4E4E7] bg-[#F7F7F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("library")}
          className="font-editorial text-2xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#BE123C]"
        >
          Lembar
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#BE123C] ${
                  isActive
                    ? "text-[#18181B] font-semibold"
                    : "text-[#52525B] hover:text-[#18181B]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#BE123C]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-[#18181B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#27272A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#BE123C]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Masukkan PDF</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Navigasi seluler"
        className="flex md:hidden items-center gap-5 overflow-x-auto border-t border-[#E4E4E7] px-6 py-2.5 text-xs font-medium"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={() => onNavigate(item.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                isActive ? "text-[#BE123C] font-semibold" : "text-[#52525B]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
