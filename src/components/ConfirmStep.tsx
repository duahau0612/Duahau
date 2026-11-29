import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import type {
  AnalysisResult,
  FlowerAnalysis,
  FlowerInput,
  ImageProvider,
  ImageProviderStatus,
  OccasionStyle,
  PlacementLocation,
  UploadedPhoto,
  VaseAnalysis,
} from '../types/arrangement';
import {
  evaluateFlowerBalance,
  getOccasionLabel,
  getPlacementLabel,
} from '../utils/arrangementLogic';
import { ErrorBanner } from './ErrorBanner';

interface ConfirmStepProps {
  vasePhotos: UploadedPhoto[];
  flowerInputs: FlowerInput[];
  occasion: OccasionStyle;
  placement: PlacementLocation;
  analysis: AnalysisResult | null;
  imageProvider: ImageProvider;
  providerStatus: ImageProviderStatus;
  onChangeImageProvider: (provider: ImageProvider) => void;
  isAnalyzing: boolean;
  isGenerating: boolean;
  generationStage: string;
  errorMessage: string | null;
  onRetryAnalyze: () => void;
  onUpdateVase: (patch: Partial<VaseAnalysis>) => void;
  onUpdateFlower: (id: string, patch: Partial<FlowerAnalysis>) => void;
  onGoToVase: () => void;
  onGoToFlowers: () => void;
  onConfirmAndGenerate: () => void;
}

const ROLE_LABELS: Record<FlowerAnalysis['role'], string> = {
  chinh: 'Hoa chính',
  phu: 'Hoa phụ',
  'la-dem': 'Lá đệm',
  'tao-dang': 'Cành tạo dáng cao',
};

export function ConfirmStep({
  vasePhotos,
  flowerInputs,
  occasion,
  placement,
  analysis,
  imageProvider,
  providerStatus,
  onChangeImageProvider,
  isAnalyzing,
  isGenerating,
  generationStage,
  errorMessage,
  onRetryAnalyze,
  onUpdateVase,
  onUpdateFlower,
  onGoToVase,
  onGoToFlowers,
  onConfirmAndGenerate,
}: ConfirmStepProps) {
  if (isAnalyzing) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EFF2EC] text-[#1F5E43] mx-auto flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-bold text-[#1C231E]">
              Đang xem ảnh bình và hoa của bạn...
            </h1>
            <p className="text-sm text-[#546057] leading-relaxed">
              Ứng dụng đang đo ước lượng chiều cao bình, độ rộng miệng bình và nhận diện từng loại hoa. Quá trình mất khoảng 5–10 giây.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isGenerating) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <div className="bg-white rounded-3xl border border-[#E3E6E0] p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#EFF2EC] text-[#1F5E43] mx-auto flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-bold text-[#1C231E]">
              Đang thiết kế bình hoa cho bạn
            </h1>
            <p className="text-sm font-medium text-[#1F5E43]">{generationStage}</p>
            <p className="text-xs text-[#546057] leading-relaxed">
              Đang gửi ảnh gốc bình và hoa của bạn để tạo mô phỏng giữ nguyên dáng bình, màu cánh hoa và viết hướng dẫn khớp từng cành.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="max-w-xl mx-auto py-6 space-y-4">
        <ErrorBanner
          title="Chưa phân tích được ảnh"
          message={
            errorMessage ||
            'Không thể phân tích ảnh lúc này. Ảnh bạn đã tải lên vẫn được giữ nguyên, hãy nhấn thử lại.'
          }
          onRetry={onRetryAnalyze}
          retryLabel="Phân tích lại"
        />
        <button
          type="button"
          onClick={onGoToFlowers}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-white border border-[#D4DCD4] text-sm font-semibold text-[#1C231E] hover:bg-[#EFF2EC] inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại chỉnh ảnh hoa</span>
        </button>
      </div>
    );
  }

  const liveBalance = evaluateFlowerBalance(analysis.vase, analysis.flowers);
  const blockingQualityIssues = analysis.qualityIssues.filter((q) => q.severity === 'error');
  const warningQualityIssues = analysis.qualityIssues.filter((q) => q.severity === 'warning');

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C231E] leading-tight">
          Bước 3: Kiểm tra lại bình &amp; hoa trước khi cắm
        </h1>
        <p className="text-base text-[#546057] leading-relaxed">
          Nếu thông số chưa sát thực tế, bạn chạm vào ô để sửa nhanh rồi nhấn tạo mẫu cắm.
        </p>
      </div>

      {errorMessage && (
        <ErrorBanner
          title="Có lỗi khi tạo mẫu cắm"
          message={errorMessage}
          onRetry={onConfirmAndGenerate}
          retryLabel="Thử tạo lại"
        />
      )}

      {/* Blurry / dark / unidentifiable photo alerts */}
      {blockingQualityIssues.length > 0 && (
        <div
          role="alert"
          className="rounded-3xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#7F1D1D]">
                Có ảnh bị mờ, tối hoặc chưa nhận ra bình/hoa
              </h2>
              <p className="text-sm text-[#991B1B]">
                Bạn nên chụp lại ảnh rõ nét hơn trên nền sáng để hình kết quả giống đúng đồ thật của bạn.
              </p>
            </div>
          </div>
          <ul className="space-y-2 pl-8">
            {blockingQualityIssues.map((issue, idx) => (
              <li key={`${issue.targetId}-${idx}`} className="text-sm text-[#7F1D1D]">
                <span className="font-semibold">{issue.targetLabel}:</span> {issue.issue}. {issue.suggestion}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2.5 pt-1 pl-8">
            <button
              type="button"
              onClick={onGoToVase}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Chụp lại ảnh bình</span>
            </button>
            <button
              type="button"
              onClick={onGoToFlowers}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#FCA5A5] text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] inline-flex items-center gap-2"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Chụp lại ảnh hoa</span>
            </button>
          </div>
        </div>
      )}

      {warningQualityIssues.length > 0 && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm text-[#92400E]">
            <p className="font-semibold">Lưu ý chất lượng ảnh</p>
            {warningQualityIssues.map((issue, idx) => (
              <p key={`${issue.targetId}-${idx}`}>
                {issue.targetLabel}: {issue.issue}. {issue.suggestion}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Proportion warning (too few or too many stems) */}
      {(liveBalance.advisory || analysis.balanceWarning) && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm text-[#92400E]">
            <p className="font-semibold">
              Tư vấn tỷ lệ hoa và bình ({liveBalance.totalStems} cành)
            </p>
            <p className="leading-relaxed">{liveBalance.advisory || analysis.balanceWarning}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editable Vase Summary */}
        <section className="lg:col-span-5 bg-white rounded-3xl border border-[#E3E6E0] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#1C231E]">Chiếc bình của bạn</h2>
            <button
              type="button"
              onClick={onGoToVase}
              className="min-h-[40px] px-3 text-xs font-semibold text-[#1F5E43] hover:bg-[#EFF2EC] rounded-xl"
            >
              Đổi ảnh bình
            </button>
          </div>

          <div className="flex items-center gap-4">
            {vasePhotos[0] && (
              <img
                src={vasePhotos[0].previewUrl}
                alt="Chiếc bình cần cắm"
                referrerPolicy="no-referrer"
                className="w-20 h-24 rounded-2xl object-cover bg-[#F7F8F6] border border-[#E3E6E0] shrink-0"
              />
            )}
            <div className="text-sm text-[#546057] space-y-1">
              <p className="font-semibold text-[#1C231E]">{analysis.vase.shape}</p>
              <p>
                {getOccasionLabel(occasion)} · {getPlacementLabel(placement)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#546057]">
                Chiều cao bình (cm)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={8}
                max={120}
                value={analysis.vase.estimatedHeightCm}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onUpdateVase({ estimatedHeightCm: Math.max(8, Math.min(120, val)) });
                  }
                }}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8F6] border border-[#D4DCD4] text-base font-semibold text-[#1C231E] tabular-nums focus:outline-none focus:border-[#1F5E43]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#546057]">
                Độ rộng miệng (cm)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={3}
                max={50}
                value={analysis.vase.mouthWidthCm}
                onChange={(e) => {
                  const val = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) {
                    onUpdateVase({ mouthWidthCm: Math.max(3, Math.min(50, val)) });
                  }
                }}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#F7F8F6] border border-[#D4DCD4] text-base font-semibold text-[#1C231E] tabular-nums focus:outline-none focus:border-[#1F5E43]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#546057]">Màu sắc bình</span>
              <input
                type="text"
                value={analysis.vase.color}
                onChange={(e) => onUpdateVase({ color: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F7F8F6] border border-[#D4DCD4] text-sm text-[#1C231E] focus:outline-none focus:border-[#1F5E43]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-xs font-semibold text-[#546057]">Chất liệu</span>
              <input
                type="text"
                value={analysis.vase.material}
                onChange={(e) => onUpdateVase({ material: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F7F8F6] border border-[#D4DCD4] text-sm text-[#1C231E] focus:outline-none focus:border-[#1F5E43]"
              />
            </label>
          </div>

          <p className="text-xs text-[#546057] leading-relaxed pt-1 border-t border-[#EFF2EC]">
            {analysis.vase.stabilityNote}
          </p>
        </section>

        {/* Editable Flowers Summary */}
        <section className="lg:col-span-7 bg-white rounded-3xl border border-[#E3E6E0] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#1C231E]">
              Các loại hoa nhận diện được ({analysis.flowers.length})
            </h2>
            <button
              type="button"
              onClick={onGoToFlowers}
              className="min-h-[40px] px-3 text-xs font-semibold text-[#1F5E43] hover:bg-[#EFF2EC] rounded-xl"
            >
              Thêm / sửa ảnh hoa
            </button>
          </div>

          <ul className="space-y-3.5">
            {analysis.flowers.map((flower, idx) => {
              const matchedInput = flowerInputs.find((f) => f.id === flower.id) ?? flowerInputs[idx];
              return (
                <li
                  key={flower.id}
                  className="rounded-2xl bg-[#F7F8F6] border border-[#E3E6E0] p-4 space-y-3"
                >
                  <div className="flex items-start gap-3.5">
                    {matchedInput?.photo && (
                      <img
                        src={matchedInput.photo.previewUrl}
                        alt={flower.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover bg-white border border-[#E3E6E0] shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <label className="block">
                        <span className="sr-only">Tên loại hoa số {idx + 1}</span>
                        <input
                          type="text"
                          value={flower.name}
                          onChange={(e) => onUpdateFlower(flower.id, { name: e.target.value })}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#D4DCD4] text-sm font-semibold text-[#1C231E] focus:outline-none focus:border-[#1F5E43]"
                        />
                      </label>
                      <p className="text-xs text-[#546057]">
                        {ROLE_LABELS[flower.role]} · Màu {flower.color} · {flower.bloomSize} · Cành dài ~{flower.estimatedStemLengthCm} cm
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E3E6E0]/70">
                    <div className="text-xs text-[#546057]">
                      <span className="font-semibold text-[#1C231E]">Số cành bạn có</span>
                      {flower.stemCountWasEstimated && (
                        <span className="block text-[#B45309]">
                          AI tạm đếm từ ảnh — bạn hãy chỉnh lại nếu khác
                        </span>
                      )}
                    </div>

                    <div className="inline-flex items-center bg-white border border-[#D4DCD4] rounded-xl overflow-hidden">
                      <button
                        type="button"
                        aria-label={`Giảm số cành ${flower.name}`}
                        onClick={() =>
                          onUpdateFlower(flower.id, {
                            stemCount: Math.max(1, flower.stemCount - 1),
                            stemCountWasEstimated: false,
                          })
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#1C231E] hover:bg-[#EFF2EC]"
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <span className="w-14 text-center text-sm font-bold text-[#1C231E] tabular-nums">
                        {flower.stemCount}
                      </span>

                      <button
                        type="button"
                        aria-label={`Tăng số cành ${flower.name}`}
                        onClick={() =>
                          onUpdateFlower(flower.id, {
                            stemCount: Math.min(60, flower.stemCount + 1),
                            stemCountWasEstimated: false,
                          })
                        }
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#1C231E] hover:bg-[#EFF2EC]"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="rounded-2xl bg-[#EFF2EC] px-4 py-3 flex items-start gap-2.5 text-sm text-[#39453C]">
            <CheckCircle2 className="w-4 h-4 text-[#1F5E43] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{analysis.summaryNote}</span>
          </div>

          {/* Image generation engine selector (Cloudflare Workers AI FLUX.2 or Gemini) */}
          <div className="rounded-2xl bg-[#F7F8F6] border border-[#E3E6E0] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C231E]">
                Máy chủ tạo ảnh mô phỏng từ ảnh thật
              </span>
              <span className="text-xs text-[#546057]">
                {providerStatus.cloudflareConfigured
                  ? 'Cloudflare AI đã sẵn sàng'
                  : 'Cấu hình mã tại Settings > Secrets'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={
                  imageProvider === 'cloudflare' ||
                  (imageProvider === 'auto' && providerStatus.cloudflareConfigured)
                }
                onClick={() => onChangeImageProvider('cloudflare')}
                className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                  imageProvider === 'cloudflare' ||
                  (imageProvider === 'auto' && providerStatus.cloudflareConfigured)
                    ? 'bg-[#1F5E43] text-white border-[#1F5E43]'
                    : 'bg-white text-[#1C231E] border-[#D4DCD4] hover:bg-[#EFF2EC]'
                }`}
              >
                Cloudflare FLUX.2
              </button>

              <button
                type="button"
                aria-pressed={
                  imageProvider === 'gemini' ||
                  (imageProvider === 'auto' && !providerStatus.cloudflareConfigured)
                }
                onClick={() => onChangeImageProvider('gemini')}
                className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                  imageProvider === 'gemini' ||
                  (imageProvider === 'auto' && !providerStatus.cloudflareConfigured)
                    ? 'bg-[#1F5E43] text-white border-[#1F5E43]'
                    : 'bg-white text-[#1C231E] border-[#D4DCD4] hover:bg-[#EFF2EC]'
                }`}
              >
                Gemini AI
              </button>
            </div>

            {(imageProvider === 'cloudflare' ||
              (imageProvider === 'auto' && providerStatus.cloudflareConfigured)) &&
              !providerStatus.cloudflareConfigured && (
                <p className="text-xs text-[#92400E] leading-relaxed">
                  Để dùng Cloudflare AI, hãy thêm 2 biến <strong className="font-semibold">CLOUDFLARE_ACCOUNT_ID</strong> và <strong className="font-semibold">CLOUDFLARE_API_TOKEN</strong> trong mục <strong className="font-semibold">Settings &gt; Secrets</strong> của AI Studio.
                </p>
              )}
          </div>

          {/* Desktop action buttons */}
          <div className="hidden lg:flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToFlowers}
              className="min-h-[54px] px-5 py-3.5 rounded-2xl bg-white border border-[#D4DCD4] text-[#1C231E] font-semibold text-base hover:bg-[#EFF2EC] transition-colors flex items-center gap-2 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span>Quay lại</span>
            </button>

            <button
              type="button"
              onClick={onConfirmAndGenerate}
              className="flex-1 min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#1F5E43] text-white font-semibold text-base hover:bg-[#174934] transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" aria-hidden="true" />
              <span>Xác nhận &amp; Tạo ảnh mẫu cắm</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
