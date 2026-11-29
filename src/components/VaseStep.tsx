import { useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, ArrowRight, Eye, Lightbulb, Sparkles } from 'lucide-react';
import type { UploadedPhoto } from '../types/arrangement';
import { compressImageFile, formatFileSizeKb } from '../utils/imageCompress';
import { SAMPLE_ASSETS } from '../data/samplePreset';

interface VaseStepProps {
  vasePhotos: UploadedPhoto[];
  validationError: string | null;
  onAddPhotos: (photos: UploadedPhoto[]) => void;
  onRemovePhoto: (id: string) => void;
  onLoadSampleVase: () => void;
  onOpenDemoResult: () => void;
  onNext: () => void;
}

export function VaseStep({
  vasePhotos,
  validationError,
  onAddPhotos,
  onRemovePhoto,
  onLoadSampleVase,
  onOpenDemoResult,
  onNext,
}: VaseStepProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setCompressing(true);
    setUploadError(null);
    try {
      const limited = Array.from(files).slice(0, Math.max(1, 3 - vasePhotos.length));
      const compressed: UploadedPhoto[] = [];
      for (const file of limited) {
        compressed.push(await compressImageFile(file, 'vase'));
      }
      onAddPhotos(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể đọc ảnh bình.');
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Main workspace column */}
      <section className="lg:col-span-7 space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C231E] leading-tight">
            Bước 1: Chụp chiếc bình bạn đang có
          </h1>
          <p className="text-base text-[#546057] leading-relaxed">
            Gửi 1 hoặc 2 góc ảnh chiếc bình thật để ứng dụng giữ nguyên đúng hình dáng, màu sắc và chất liệu khi tạo mẫu cắm.
          </p>
        </div>

        {/* Upload actions */}
        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 sm:p-6 space-y-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={compressing || vasePhotos.length >= 3}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[56px] px-5 py-3.5 rounded-2xl bg-[#1F5E43] text-white font-semibold text-base hover:bg-[#174934] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50"
            >
              <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{compressing ? 'Đang nén ảnh...' : 'Chụp ảnh bình'}</span>
            </button>

            <button
              type="button"
              disabled={compressing || vasePhotos.length >= 3}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[56px] px-5 py-3.5 rounded-2xl bg-[#EFF2EC] text-[#1C231E] font-semibold text-base hover:bg-[#E4E9E0] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 disabled:opacity-50"
            >
              <ImagePlus className="w-5 h-5 text-[#1F5E43] shrink-0" aria-hidden="true" />
              <span>Chọn từ thư viện</span>
            </button>
          </div>

          <p className="text-xs text-[#546057] text-center">
            Hỗ trợ tối đa 3 ảnh (chính diện &amp; góc miệng bình) · Ảnh tự động nén nhẹ cho điện thoại
          </p>

          {(uploadError || validationError) && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              {uploadError || validationError}
            </div>
          )}

          {/* Uploaded vase thumbnails */}
          {vasePhotos.length > 0 ? (
            <div className="pt-2 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold text-[#1C231E]">
                  Ảnh bình đã chọn ({vasePhotos.length}/3)
                </span>
                <span className="text-xs text-[#546057]">Nhấn thùng rác để đổi ảnh khác</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {vasePhotos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="relative rounded-2xl overflow-hidden bg-[#F7F8F6] border border-[#E3E6E0] aspect-[3/4]"
                  >
                    <img
                      src={photo.previewUrl}
                      alt={`Ảnh bình số ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-2.5 flex items-end justify-between">
                      <span className="text-xs font-medium text-white truncate">
                        Bình #{idx + 1}
                        {photo.sizeBytes ? ` · ${formatFileSizeKb(photo.sizeBytes)}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemovePhoto(photo.id)}
                        aria-label={`Xóa ảnh bình số ${idx + 1}`}
                        className="min-h-[36px] min-w-[36px] rounded-xl bg-white/90 text-[#B91C1C] hover:bg-white flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-[#EFF2EC] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <p className="text-sm text-[#546057]">Chưa sẵn bình bên cạnh để chụp?</p>
              <button
                type="button"
                onClick={onLoadSampleVase}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DCD4] text-sm font-semibold text-[#1F5E43] hover:bg-[#EFF2EC] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Dùng ảnh bình mẫu thử</span>
              </button>
            </div>
          )}
        </div>

        {/* Desktop primary continue button (mobile has sticky bottom CTA too) */}
        <div className="hidden lg:block">
          <button
            type="button"
            onClick={onNext}
            className={`w-full min-h-[54px] px-6 py-3.5 rounded-2xl font-semibold text-base transition-colors flex items-center justify-center gap-2 ${
              vasePhotos.length > 0
                ? 'bg-[#1F5E43] text-white hover:bg-[#174934]'
                : 'bg-[#E4E9E0] text-[#424E45] hover:bg-[#D8DFD4]'
            }`}
          >
            <span>Tiếp tục: Thêm các loại hoa</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Right side helpful guide & visual example */}
      <aside className="lg:col-span-5 space-y-4">
        <div className="bg-[#EFF2EC] rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C231E]">
            <Lightbulb className="w-4 h-4 text-[#1F5E43]" aria-hidden="true" />
            <span>Mẹo chụp để ảnh kết quả giống bình thật nhất</span>
          </div>
          <ul className="space-y-2 text-sm text-[#424E45] leading-relaxed">
            <li>• Đặt bình trên bàn sáng màu, phông nền tường trơn ít đồ đạc phía sau.</li>
            <li>• Giữ điện thoại ngang tầm bình, chụp thấy trọn từ đáy đến miệng bình.</li>
            <li>• Tránh chụp ngược sáng hoặc nơi quá tối làm lệch màu men bình.</li>
          </ul>
        </div>

        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-4 flex items-center gap-4">
          <img
            src={SAMPLE_ASSETS.finished}
            alt="Ảnh mẫu một bình hoa gốm đã cắm hoàn chỉnh"
            referrerPolicy="no-referrer"
            className="w-20 h-24 rounded-2xl object-cover shrink-0 bg-[#F7F8F6]"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-sm font-semibold text-[#1C231E]">Xem trước kết quả mẫu</p>
            <p className="text-xs text-[#546057] leading-relaxed">
              Xem cách ứng dụng tạo ảnh bình hoa hoàn chỉnh cùng hướng dẫn cắt cành từng bước.
            </p>
            <button
              type="button"
              onClick={onOpenDemoResult}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EFF2EC] text-xs font-semibold text-[#1F5E43] hover:bg-[#E4E9E0] transition-colors inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem bình mẫu hoàn chỉnh</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
