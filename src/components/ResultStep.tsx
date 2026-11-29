import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Expand,
  Lightbulb,
  Loader2,
  PlusCircle,
  RefreshCw,
  Scissors,
  Wrench,
} from 'lucide-react';
import type { ImageProvider, ImageProviderStatus, SessionResult } from '../types/arrangement';
import { getOccasionLabel, getPlacementLabel } from '../utils/arrangementLogic';

interface ResultStepProps {
  session: SessionResult;
  imageProvider: ImageProvider;
  providerStatus: ImageProviderStatus;
  isRegeneratingImage: boolean;
  onRegenerateImage: (overrideProvider?: 'cloudflare' | 'gemini') => void;
  onStartNew: () => void;
  onOpenZoom: (imageUrl: string, title: string) => void;
}

export function ResultStep({
  session,
  providerStatus,
  isRegeneratingImage,
  onRegenerateImage,
  onStartNew,
  onOpenZoom,
}: ResultStepProps) {
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [savedNotice, setSavedNotice] = useState(false);

  const toggleStepDone = (stepNumber: number) => {
    setCompletedSteps((prev) => ({ ...prev, [stepNumber]: !prev[stepNumber] }));
  };

  const handleDownloadImage = () => {
    if (!session.resultImageUrl) return;
    const link = document.createElement('a');
    link.href = session.resultImageUrl;
    link.download = `binh-hoa-${session.id.slice(-6)}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const toolItems = session.guide.prepList.filter((i) => i.category === 'dung-cu');
  const flowerPrepItems = session.guide.prepList.filter((i) => i.category === 'hoa');

  return (
    <div className="space-y-6 pb-8">
      {/* Header summary */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-[#546057] flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{getOccasionLabel(session.occasion)}</span>
          <span aria-hidden="true">·</span>
          <span>Đặt tại {getPlacementLabel(session.placement)}</span>
          <span aria-hidden="true">·</span>
          <span>
            Cao tổng ~{session.plan.targetHeightCm} cm ({session.plan.totalHeightRatio}× chiều cao bình)
          </span>
          {session.isDemoSample && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1F5E43]">Bình mẫu tham khảo</span>
            </>
          )}
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C231E] leading-tight">
          {session.guide.summaryTitle}
        </h1>
      </div>

      {/* Main 2-column desktop / stacked mobile layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left column: Result Image + Actions + Original Reference Strip */}
        <section className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white rounded-3xl border border-[#E3E6E0] overflow-hidden">
            {session.resultImageUrl ? (
              <div className="relative bg-[#F7F8F6]">
                <button
                  type="button"
                  onClick={() =>
                    onOpenZoom(session.resultImageUrl!, session.guide.summaryTitle)
                  }
                  aria-label="Nhấn để phóng to ảnh bình hoa kết quả"
                  className="block w-full text-left group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E43]"
                >
                  <img
                    src={session.resultImageUrl}
                    alt={`Ảnh mô phỏng ${session.guide.summaryTitle}`}
                    referrerPolicy="no-referrer"
                    className={`w-full aspect-[3/4] object-cover transition-opacity ${
                      isRegeneratingImage ? 'opacity-45' : 'opacity-100'
                    }`}
                  />
                  <span className="absolute bottom-3 right-3 min-h-[40px] px-3 py-1.5 rounded-xl bg-black/70 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm">
                    <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nhấn phóng to</span>
                  </span>
                </button>

                {isRegeneratingImage && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 backdrop-blur-[2px] p-6 text-center gap-2">
                    <Loader2 className="w-8 h-8 text-[#1F5E43] animate-spin" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#1C231E]">
                      Đang tạo phương án cắm khác từ ảnh gốc...
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Honest fallback when AI image generation could not complete (e.g. billing required or network error) */
              <div className="p-5 sm:p-6 space-y-4 bg-[#FAFBF9]">
                <div
                  role="alert"
                  className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#78350F]">
                        Chưa tạo được ảnh mô phỏng AI
                      </p>
                      <p className="text-xs text-[#92400E] leading-relaxed">
                        {session.imageError ||
                          'Không thể tạo ảnh mô phỏng lúc này. Bạn vẫn có thể làm theo đúng hướng dẫn chi tiết từng bước bên dưới.'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isRegeneratingImage}
                      onClick={() => onRegenerateImage('cloudflare')}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1F5E43] text-white text-xs sm:text-sm font-semibold hover:bg-[#174934] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-70 whitespace-nowrap"
                    >
                      {isRegeneratingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {isRegeneratingImage
                          ? 'Đang tạo ảnh...'
                          : providerStatus.cloudflareConfigured
                            ? 'Tạo bằng Cloudflare AI'
                            : 'Thử Cloudflare AI'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isRegeneratingImage}
                      onClick={() => onRegenerateImage('gemini')}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#D4DCD4] text-[#1C231E] text-xs sm:text-sm font-semibold hover:bg-[#EFF2EC] transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw className="w-4 h-4 text-[#1F5E43]" aria-hidden="true" />
                      <span>Thử bằng Gemini AI</span>
                    </button>
                  </div>
                </div>

                {/* Structured placement board using user's actual photos (clearly labeled as a diagram) */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#546057]">
                    Sơ đồ bố cục cắm từ vật liệu thật của bạn
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {session.plan.placements.map((pl) => {
                      const srcPhoto = session.flowerInputs.find((f) => f.id === pl.flowerId)?.photo;
                      return (
                        <div
                          key={pl.flowerId}
                          className="rounded-xl bg-white border border-[#E3E6E0] p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center gap-2">
                            {srcPhoto && (
                              <img
                                src={srcPhoto.previewUrl}
                                alt={pl.flowerName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1C231E] truncate">
                                {pl.flowerName}
                              </p>
                              <p className="text-xs text-[#1F5E43] font-semibold tabular-nums">
                                {pl.stemsUsed} cành · {pl.cutLengthCm} cm
                              </p>
                            </div>
                          </div>
                          <p className="text-[11px] text-[#546057] leading-snug">
                            {pl.positionDescription}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Disclaimer + Primary Actions */}
            <div className="p-4 sm:p-5 space-y-4">
              <p className="text-xs text-[#546057] text-center">
                Hình là mô phỏng bằng AI, có thể khác nhẹ thực tế.
                {session.imageProviderUsed && (
                  <span>
                    {' '}
                    · Tạo bởi{' '}
                    {session.imageProviderUsed === 'cloudflare'
                      ? (() => {
                          const modelId = session.imageModelUsed || providerStatus.cloudflareModel;
                          if (modelId.includes('flux-2-klein-9b')) return 'Cloudflare AI (FLUX.2 Klein 9B)';
                          if (modelId.includes('flux-2-klein-4b')) return 'Cloudflare AI (FLUX.2 Klein 4B)';
                          if (modelId.includes('flux-1-schnell')) return 'Cloudflare AI (FLUX.1 Schnell)';
                          return 'Cloudflare AI (FLUX.2 Dev · giữ ảnh gốc)';
                        })()
                      : 'Gemini AI'}
                  </span>
                )}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!session.resultImageUrl}
                  onClick={handleDownloadImage}
                  className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#1F5E43] text-white text-sm font-semibold hover:bg-[#174934] transition-colors flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  {savedNotice ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Download className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{savedNotice ? 'Đã lưu ảnh' : 'Lưu ảnh'}</span>
                </button>

                <button
                  type="button"
                  disabled={isRegeneratingImage}
                  onClick={() => onRegenerateImage()}
                  className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#EFF2EC] text-[#1C231E] text-sm font-semibold hover:bg-[#E4E9E0] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isRegeneratingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#1F5E43]" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-[#1F5E43]" aria-hidden="true" />
                  )}
                  <span>Tạo lại</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onStartNew}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-white border border-[#D4DCD4] text-[#1C231E] text-sm font-semibold hover:bg-[#F7F8F6] transition-colors flex items-center justify-center gap-2"
              >
                <PlusCircle className="w-4 h-4 text-[#1F5E43]" aria-hidden="true" />
                <span>Làm bình mới</span>
              </button>
            </div>
          </div>

          {/* Reference materials strip to visually verify match */}
          <div className="bg-white rounded-3xl border border-[#E3E6E0] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#546057]">
              Ảnh vật liệu gốc đã dùng để mô phỏng
            </p>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {session.vasePhotos[0] && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenZoom(session.vasePhotos[0].previewUrl, 'Ảnh bình gốc')
                  }
                  className="shrink-0 w-14 h-16 rounded-xl overflow-hidden border border-[#E3E6E0] bg-[#F7F8F6]"
                  aria-label="Phóng to ảnh bình gốc"
                >
                  <img
                    src={session.vasePhotos[0].previewUrl}
                    alt="Bình gốc"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              )}
              {session.flowerInputs.map((f, idx) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    onOpenZoom(f.photo.previewUrl, f.label || `Hoa gốc #${idx + 1}`)
                  }
                  className="shrink-0 w-16 h-16 rounded-xl overflow-hidden border border-[#E3E6E0] bg-[#F7F8F6]"
                  aria-label={`Phóng to ảnh ${f.label || `hoa số ${idx + 1}`}`}
                >
                  <img
                    src={f.photo.previewUrl}
                    alt={f.label || `Hoa #${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right column: Complete step-by-step guide */}
        <section className="lg:col-span-7 space-y-6">
          {/* Plan overview */}
          <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-[#1C231E]">
                Kiểu cắm: {session.plan.styleName}
              </h2>
              <span className="text-sm font-semibold text-[#1F5E43] tabular-nums">
                Tỷ lệ cao {session.plan.totalHeightRatio}× bình (~{session.plan.targetHeightCm} cm)
              </span>
            </div>

            <p className="text-sm sm:text-base text-[#424E45] leading-relaxed">
              {session.plan.compositionSummary}
            </p>

            {session.plan.adjustmentNote && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 text-sm text-[#92400E] leading-relaxed">
                <span className="font-semibold">Điều chỉnh theo số lượng hoa của bạn: </span>
                {session.plan.adjustmentNote}
              </div>
            )}
          </div>

          {/* 1. Preparation list */}
          <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Scissors className="w-5 h-5 text-[#1F5E43]" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[#1C231E]">
                1. Danh sách chuẩn bị
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#F7F8F6] p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-[#1C231E]">
                  Hoa sẽ dùng (khớp với ảnh)
                </h3>
                <ul className="space-y-2">
                  {flowerPrepItems.map((item, idx) => (
                    <li key={`f-prep-${idx}`} className="text-sm leading-snug">
                      <span className="font-semibold text-[#1C231E]">{item.name}</span>
                      <span className="block text-xs text-[#546057]">{item.detail}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-[#F7F8F6] p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-[#1C231E]">Dụng cụ cần thêm</h3>
                <ul className="space-y-2">
                  {toolItems.map((item, idx) => (
                    <li key={`t-prep-${idx}`} className="text-sm leading-snug">
                      <span className="font-semibold text-[#1C231E]">{item.name}</span>
                      {item.detail && (
                        <span className="block text-xs text-[#546057]">{item.detail}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* 2. Numbered step-by-step instructions */}
          <div className="space-y-3.5">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="font-serif text-xl font-bold text-[#1C231E]">
                2. Hướng dẫn cắm từng bước
              </h2>
              <span className="text-xs text-[#546057]">Chạm ô tròn để đánh dấu đã xong</span>
            </div>

            <ol className="space-y-4">
              {session.guide.steps.map((step) => {
                const isDone = Boolean(completedSteps[step.stepNumber]);
                return (
                  <li
                    key={step.stepNumber}
                    className={`bg-white rounded-3xl border p-5 sm:p-6 space-y-4 transition-colors ${
                      isDone ? 'border-[#1F5E43]/40 bg-[#F9FBF9]' : 'border-[#E3E6E0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span
                          className={`w-8 h-8 rounded-full text-sm font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5 ${
                            isDone
                              ? 'bg-[#1F5E43] text-white'
                              : 'bg-[#EFF2EC] text-[#1F5E43]'
                          }`}
                        >
                          {isDone ? <Check className="w-4 h-4" aria-hidden="true" /> : step.stepNumber}
                        </span>
                        <h3
                          className={`text-base sm:text-lg font-bold leading-snug ${
                            isDone ? 'text-[#546057] line-through' : 'text-[#1C231E]'
                          }`}
                        >
                          {step.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        aria-pressed={isDone}
                        aria-label={`Đánh dấu hoàn thành bước ${step.stepNumber}: ${step.title}`}
                        onClick={() => toggleStepDone(step.stepNumber)}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isDone
                            ? 'bg-[#1F5E43] text-white'
                            : 'bg-[#F7F8F6] text-[#546057] hover:bg-[#EFF2EC]'
                        }`}
                      >
                        {isDone ? 'Đã xong' : 'Đánh dấu'}
                      </button>
                    </div>

                    <p className="text-sm sm:text-base text-[#2E3831] leading-relaxed">
                      {step.action}
                    </p>

                    <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div className="rounded-2xl bg-[#F7F8F6] p-3">
                        <dt className="text-xs font-medium text-[#546057]">Độ dài cắt cành</dt>
                        <dd className="text-sm font-semibold text-[#1C231E] mt-0.5 leading-snug">
                          {step.cutLength}
                        </dd>
                      </div>
                      <div className="rounded-2xl bg-[#F7F8F6] p-3">
                        <dt className="text-xs font-medium text-[#546057]">Vị trí cắm</dt>
                        <dd className="text-sm font-semibold text-[#1C231E] mt-0.5 leading-snug">
                          {step.placement}
                        </dd>
                      </div>
                      <div className="rounded-2xl bg-[#F7F8F6] p-3">
                        <dt className="text-xs font-medium text-[#546057]">Góc nghiêng</dt>
                        <dd className="text-sm font-semibold text-[#1C231E] mt-0.5 leading-snug">
                          {step.tiltAngle}
                        </dd>
                      </div>
                    </dl>

                    <div className="rounded-2xl bg-[#EFF2EC] px-4 py-3 flex items-start gap-2.5 text-sm text-[#1C231E]">
                      <Lightbulb className="w-4 h-4 text-[#1F5E43] shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="leading-relaxed">
                        {step.tip.startsWith('Mẹo') ? step.tip : `Mẹo: ${step.tip}`}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* 3. Common Mistakes & Quick Fixes + Natural Shaping Tips */}
          <div className="bg-white rounded-3xl border border-[#E3E6E0] p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Wrench className="w-5 h-5 text-[#1F5E43]" aria-hidden="true" />
              <h2 className="font-serif text-xl font-bold text-[#1C231E]">
                3. Lỗi thường gặp &amp; cách chỉnh nhanh
              </h2>
            </div>

            <div className="divide-y divide-[#EFF2EC]">
              {session.guide.commonMistakes.map((item, idx) => (
                <div key={`mistake-${idx}`} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                  <p className="text-sm font-bold text-[#1C231E]">{item.problem}</p>
                  <p className="text-sm text-[#424E45] leading-relaxed">
                    Cách sửa nhanh: {item.quickFix}
                  </p>
                </div>
              ))}
            </div>

            {session.guide.naturalShapingTips.length > 0 && (
              <div className="pt-4 border-t border-[#EFF2EC] space-y-2.5">
                <h3 className="text-base font-bold text-[#1C231E]">
                  Cách chỉnh lá và cánh cho giống hoa thật
                </h3>
                <ul className="space-y-2 text-sm text-[#424E45] leading-relaxed">
                  {session.guide.naturalShapingTips.map((tip, idx) => (
                    <li key={`shape-${idx}`} className="flex items-start gap-2">
                      <span className="font-bold text-[#1F5E43] shrink-0">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
