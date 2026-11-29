import { useEffect } from 'react';
import { Clock, Eye, Trash2, X } from 'lucide-react';
import type { SessionResult } from '../types/arrangement';
import { formatTimeLabel, getOccasionLabel } from '../utils/arrangementLogic';

interface HistoryDrawerProps {
  open: boolean;
  history: SessionResult[];
  activeSessionId: string | null;
  onClose: () => void;
  onSelectSession: (session: SessionResult) => void;
  onDeleteSession: (id: string) => void;
  onOpenDemoSample: () => void;
}

export function HistoryDrawer({
  open,
  history,
  activeSessionId,
  onClose,
  onSelectSession,
  onDeleteSession,
  onOpenDemoSample,
}: HistoryDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lịch sử các bình cắm trong phiên"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-[#E3E6E0] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#1C231E]">
              Lịch sử bình đã cắm
            </h2>
            <p className="text-xs text-[#546057]">Lưu tạm trong phiên làm việc hiện tại</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng lịch sử"
            className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-[#EFF2EC] text-[#1C231E] flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {history.length === 0 ? (
            <div className="rounded-2xl bg-[#F7F8F6] border border-[#E3E6E0] p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-[#1C231E]">
                Chưa có bình hoa nào trong phiên này
              </p>
              <p className="text-xs text-[#546057] leading-relaxed">
                Sau khi bạn tạo xong bình hoa, kết quả sẽ được lưu tại đây để dễ so sánh hoặc xem lại hướng dẫn.
              </p>
              <button
                type="button"
                onClick={() => {
                  onOpenDemoSample();
                  onClose();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1F5E43] text-white text-sm font-semibold hover:bg-[#174934] inline-flex items-center gap-2"
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>Xem bình mẫu hoàn chỉnh</span>
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {history.map((item) => {
                const isActive = item.id === activeSessionId;
                const thumb = item.resultImageUrl || item.vasePhotos[0]?.previewUrl;
                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                      isActive
                        ? 'border-[#1F5E43] bg-[#F4F8F5]'
                        : 'border-[#E3E6E0] bg-white hover:bg-[#F7F8F6]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(item);
                        onClose();
                      }}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.plan.styleName}
                          referrerPolicy="no-referrer"
                          className="w-16 h-20 rounded-xl object-cover bg-[#F7F8F6] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-20 rounded-xl bg-[#EFF2EC] shrink-0" />
                      )}
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-[#1C231E] truncate">
                          {item.plan.styleName}
                        </p>
                        <p className="text-xs text-[#546057] truncate">
                          {getOccasionLabel(item.occasion)} · {item.analysis.flowers.length} loại hoa
                        </p>
                        <p className="text-xs text-[#6E7A71] flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{formatTimeLabel(item.createdAt)}</span>
                          {item.isDemoSample && <span>· Mẫu sẵn</span>}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteSession(item.id)}
                      aria-label={`Xóa bình ${item.plan.styleName} khỏi lịch sử`}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-[#B91C1C] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
