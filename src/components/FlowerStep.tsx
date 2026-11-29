import { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Minus,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Sparkles,
} from 'lucide-react';
import type {
  FlowerInput,
  OccasionStyle,
  PlacementLocation,
  UploadedPhoto,
} from '../types/arrangement';
import { OCCASION_OPTIONS, PLACEMENT_OPTIONS } from '../types/arrangement';
import { compressImageFile } from '../utils/imageCompress';

interface FlowerStepProps {
  vasePhotos: UploadedPhoto[];
  flowerInputs: FlowerInput[];
  occasion: OccasionStyle;
  placement: PlacementLocation;
  validationError: string | null;
  onAddFlowers: (newFlowers: FlowerInput[]) => void;
  onUpdateFlowerCount: (id: string, count: number | null) => void;
  onRemoveFlower: (id: string) => void;
  onLoadSampleFlowers: () => void;
  onChangeOccasion: (value: OccasionStyle) => void;
  onChangePlacement: (value: PlacementLocation) => void;
  onBack: () => void;
  onNext: () => void;
}

export function FlowerStep({
  vasePhotos,
  flowerInputs,
  occasion,
  placement,
  validationError,
  onAddFlowers,
  onUpdateFlowerCount,
  onRemoveFlower,
  onLoadSampleFlowers,
  onChangeOccasion,
  onChangePlacement,
  onBack,
  onNext,
}: FlowerStepProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setCompressing(true);
    setUploadError(null);
    try {
      const remaining = Math.max(1, 8 - flowerInputs.length);
      const selected = Array.from(files).slice(0, remaining);
      const items: FlowerInput[] = [];
      for (const file of selected) {
        const photo = await compressImageFile(file, 'flower');
        items.push({
          id: `flower-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          photo,
          stemCount: null,
        });
      }
      onAddFlowers(items);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không thể đọc ảnh hoa.');
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Main flowers upload & list */}
      <section className="lg:col-span-7 space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C231E] leading-tight">
            Bước 2: Thêm từng loại hoa &amp; lá bạn có
          </h1>
          <p className="text-base text-[#546057] leading-relaxed">
            Mỗi loại hoa chụp 1 tấm riêng rồi nhập số cành (có thể bỏ trống nếu bạn chưa chắc số lượng).
          </p>
        </div>

        <div className="rounded-2xl bg-[#EFF2EC] px-4 py-3 flex items-start gap-2.5 text-sm text-[#39453C]">
          <Lightbulb className="w-4 h-4 text-[#1F5E43] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Chụp từng loại hoa trên nền trơn, đủ sáng sẽ giúp ảnh kết quả giữ đúng màu sắc và kiểu cánh hoa thật hơn.
          </span>
        </div>

        {/* Add flower buttons */}
        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 space-y-4">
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
              disabled={compressing || flowerInputs.length >= 8}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[54px] px-4 py-3 rounded-2xl bg-[#1F5E43] text-white font-semibold text-base hover:bg-[#174934] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{compressing ? 'Đang nén ảnh...' : 'Chụp thêm loại hoa'}</span>
            </button>

            <button
              type="button"
              disabled={compressing || flowerInputs.length >= 8}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[54px] px-4 py-3 rounded-2xl bg-[#EFF2EC] text-[#1C231E] font-semibold text-base hover:bg-[#E4E9E0] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ImagePlus className="w-5 h-5 text-[#1F5E43] shrink-0" aria-hidden="true" />
              <span>Chọn ảnh từ thư viện</span>
            </button>
          </div>

          {(uploadError || validationError) && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              {uploadError || validationError}
            </div>
          )}

          {flowerInputs.length === 0 ? (
            <div className="pt-2 border-t border-[#EFF2EC] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <p className="text-sm text-[#546057]">Chưa có ảnh hoa sẵn trong máy?</p>
              <button
                type="button"
                onClick={onLoadSampleFlowers}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4DCD4] text-sm font-semibold text-[#1F5E43] hover:bg-[#EFF2EC] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Dùng bộ 3 loại hoa mẫu</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              <p className="text-sm font-semibold text-[#1C231E]">
                Danh sách hoa đã thêm ({flowerInputs.length} loại)
              </p>

              <ul className="space-y-3">
                {flowerInputs.map((item, idx) => (
                  <li
                    key={item.id}
                    className="rounded-2xl bg-[#F7F8F6] border border-[#E3E6E0] p-3 sm:p-4 flex items-center gap-3.5"
                  >
                    <img
                      src={item.photo.previewUrl}
                      alt={item.label || `Loại hoa số ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-xl object-cover bg-white border border-[#E3E6E0] shrink-0"
                    />

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1C231E] truncate">
                            {item.label || `Loại hoa #${idx + 1}`}
                          </p>
                          <p className="text-xs text-[#546057]">
                            {item.stemCount === null
                              ? 'Bỏ trống (AI sẽ tự đếm từ ảnh)'
                              : `Đang có ${item.stemCount} cành`}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveFlower(item.id)}
                          aria-label={`Xóa ${item.label || `loại hoa số ${idx + 1}`}`}
                          className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-xl text-[#B91C1C] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center bg-white border border-[#D4DCD4] rounded-xl overflow-hidden">
                          <button
                            type="button"
                            aria-label={`Giảm số cành của ${item.label || `loại hoa số ${idx + 1}`}`}
                            onClick={() => {
                              const current = item.stemCount ?? 1;
                              onUpdateFlowerCount(item.id, current <= 1 ? null : current - 1);
                            }}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#1C231E] hover:bg-[#EFF2EC]"
                          >
                            <Minus className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={60}
                            placeholder="Số cành"
                            aria-label={`Số cành của ${item.label || `loại hoa số ${idx + 1}`}`}
                            value={item.stemCount === null ? '' : item.stemCount}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (raw === '') {
                                onUpdateFlowerCount(item.id, null);
                                return;
                              }
                              const parsed = Number.parseInt(raw, 10);
                              if (!Number.isNaN(parsed)) {
                                onUpdateFlowerCount(item.id, Math.max(1, Math.min(60, parsed)));
                              }
                            }}
                            className="w-20 h-[44px] text-center text-sm font-semibold text-[#1C231E] tabular-nums focus:outline-none"
                          />

                          <button
                            type="button"
                            aria-label={`Tăng số cành của ${item.label || `loại hoa số ${idx + 1}`}`}
                            onClick={() => {
                              const current = item.stemCount ?? 0;
                              onUpdateFlowerCount(item.id, Math.min(60, current + 1));
                            }}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#1C231E] hover:bg-[#EFF2EC]"
                          >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>

                        {item.stemCount !== null && (
                          <button
                            type="button"
                            onClick={() => onUpdateFlowerCount(item.id, null)}
                            className="min-h-[44px] px-2.5 text-xs font-medium text-[#546057] hover:text-[#1C231E] underline underline-offset-2"
                          >
                            Chưa chắc
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Right column: Occasion, Placement & Vase summary */}
      <aside className="lg:col-span-5 space-y-5">
        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 space-y-5">
          <div className="space-y-2.5">
            <h2 className="text-base font-semibold text-[#1C231E]">
              Dịp / Phong cách (tùy chọn)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {OCCASION_OPTIONS.map((opt) => {
                const active = occasion === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeOccasion(opt.value)}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl text-sm font-medium text-left transition-colors border ${
                      active
                        ? 'bg-[#1F5E43] text-white border-[#1F5E43]'
                        : 'bg-[#F7F8F6] text-[#1C231E] border-[#E3E6E0] hover:bg-[#EFF2EC]'
                    }`}
                  >
                    <span className="block truncate font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-[#EFF2EC]">
            <h2 className="text-base font-semibold text-[#1C231E]">
              Vị trí đặt bình (tùy chọn)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {PLACEMENT_OPTIONS.map((opt) => {
                const active = placement === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangePlacement(opt.value)}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-xl text-sm font-medium text-left transition-colors border ${
                      active
                        ? 'bg-[#1F5E43] text-white border-[#1F5E43]'
                        : 'bg-[#F7F8F6] text-[#1C231E] border-[#E3E6E0] hover:bg-[#EFF2EC]'
                    }`}
                  >
                    <span className="block truncate font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected vase reminder */}
        {vasePhotos.length > 0 && (
          <div className="bg-[#EFF2EC] rounded-2xl p-3.5 flex items-center gap-3">
            <img
              src={vasePhotos[0].previewUrl}
              alt="Chiếc bình đã chọn"
              referrerPolicy="no-referrer"
              className="w-12 h-14 rounded-xl object-cover bg-white shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#546057]">Bình đã chọn</p>
              <p className="text-sm font-semibold text-[#1C231E] truncate">
                {vasePhotos.length} ảnh bình sẵn sàng
              </p>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 text-sm font-semibold text-[#1F5E43] hover:underline whitespace-nowrap"
            >
              Đổi bình
            </button>
          </div>
        )}

        {/* Desktop action buttons */}
        <div className="hidden lg:flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[54px] px-5 py-3.5 rounded-2xl bg-white border border-[#D4DCD4] text-[#1C231E] font-semibold text-base hover:bg-[#EFF2EC] transition-colors flex items-center justify-center gap-2 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span>Quay lại</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            className={`flex-1 min-h-[54px] px-5 py-3.5 rounded-2xl font-semibold text-base transition-colors flex items-center justify-center gap-2 ${
              flowerInputs.length > 0
                ? 'bg-[#1F5E43] text-white hover:bg-[#174934]'
                : 'bg-[#E4E9E0] text-[#424E45] hover:bg-[#D8DFD4]'
            }`}
          >
            <span>Phân tích bình &amp; hoa</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
}
