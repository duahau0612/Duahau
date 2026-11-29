import { History, Plus } from 'lucide-react';

interface TopBarProps {
  historyCount: number;
  onOpenHistory: () => void;
  onStartNew: () => void;
  showNewButton: boolean;
}

export function TopBar({
  historyCount,
  onOpenHistory,
  onStartNew,
  showNewButton,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white/92 backdrop-blur-md border-b border-[#E3E6E0]">
      <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#1C231E] whitespace-nowrap shrink-0"
        >
          Cắm Hoa Thông Minh
        </a>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {showNewButton && (
            <button
              type="button"
              onClick={onStartNew}
              aria-label="Làm bình hoa mới"
              className="min-h-[44px] px-3 sm:px-3.5 text-sm font-medium text-[#1F5E43] hover:bg-[#EFF2EC] rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="sm:hidden">Mới</span>
              <span className="hidden sm:inline">Bình mới</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHistory}
            aria-label={`Mở lịch sử phiên làm việc (${historyCount} bình)`}
            className="min-h-[44px] px-3 sm:px-3.5 text-sm font-medium text-[#1C231E] hover:bg-[#EFF2EC] rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <History className="w-4 h-4 text-[#1F5E43]" aria-hidden="true" />
            <span>Lịch sử</span>
            {historyCount > 0 && (
              <span className="text-xs font-semibold text-[#546057] tabular-nums">
                ({historyCount})
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
