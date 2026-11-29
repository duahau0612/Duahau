import { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageLightboxProps {
  imageUrl: string | null;
  title: string;
  onClose: () => void;
}

export function ImageLightbox({ imageUrl, title, onClose }: ImageLightboxProps) {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!imageUrl) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem phóng to: ${title}`}
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white border-b border-white/15">
        <p className="text-sm font-semibold truncate">{title}</p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'Thu nhỏ ảnh về mặc định' : 'Phóng to chi tiết ảnh'}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            {zoomed ? (
              <>
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
                <span>Thu nhỏ</span>
              </>
            ) : (
              <>
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
                <span>Phóng to</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung xem phóng to"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onClick={() => setZoomed((z) => !z)}
          className={`rounded-2xl transition-transform duration-200 cursor-zoom-in ${
            zoomed
              ? 'max-w-none w-[150vw] sm:w-[900px] cursor-zoom-out'
              : 'max-h-[82vh] max-w-full object-contain'
          }`}
        />
      </div>
    </div>
  );
}
