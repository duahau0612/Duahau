import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import type {
  AnalysisResult,
  ArrangementGuide,
  ArrangementPlan,
  FlowerAnalysis,
  FlowerInput,
  ImageProvider,
  ImageProviderStatus,
  OccasionStyle,
  PlacementLocation,
  SessionResult,
  UploadedPhoto,
  VaseAnalysis,
  WizardStep,
} from './types/arrangement';
import {
  addSessionHistory,
  DEFAULT_CLOUDFLARE_IMAGE_MODEL,
  removeSessionHistory,
  selectActiveImageProvider,
  validateFlowerStep,
  validateVaseStep,
} from './utils/arrangementLogic';
import { ensurePhotoBase64 } from './utils/imageCompress';
import {
  createSampleFlowerInputs,
  createSampleVasePhoto,
  DEMO_REFERENCE_SESSION,
} from './data/samplePreset';
import { TopBar } from './components/TopBar';
import { StepProgress, stepToIndex } from './components/StepProgress';
import { VaseStep } from './components/VaseStep';
import { FlowerStep } from './components/FlowerStep';
import { ConfirmStep } from './components/ConfirmStep';
import { ResultStep } from './components/ResultStep';
import { ImageLightbox } from './components/ImageLightbox';
import { HistoryDrawer } from './components/HistoryDrawer';

export default function App() {
  const [step, setStep] = useState<WizardStep>('vase');
  const [maxReachedStep, setMaxReachedStep] = useState<number>(0);

  // Step 1 & 2 inputs (preserved across retries and errors)
  const [vasePhotos, setVasePhotos] = useState<UploadedPhoto[]>([]);
  const [flowerInputs, setFlowerInputs] = useState<FlowerInput[]>([]);
  const [occasion, setOccasion] = useState<OccasionStyle>('phong-khach');
  const [placement, setPlacement] = useState<PlacementLocation>('ban-tra');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Step 3 analysis & processing states
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [apiError, setApiError] = useState<string | null>(null);

  // Step 4 result & history
  const [activeSession, setActiveSession] = useState<SessionResult | null>(null);
  const [history, setHistory] = useState<SessionResult[]>([]);
  const [isRegeneratingImage, setIsRegeneratingImage] = useState(false);
  const [variationCount, setVariationCount] = useState(0);

  // Image provider state (Cloudflare Workers AI FLUX.2 vs Gemini)
  const [imageProvider, setImageProvider] = useState<ImageProvider>('auto');
  const [providerStatus, setProviderStatus] = useState<ImageProviderStatus>({
    cloudflareConfigured: false,
    cloudflareModel: DEFAULT_CLOUDFLARE_IMAGE_MODEL,
    defaultProvider: 'gemini',
  });

  // Modals / Drawers
  const [historyOpen, setHistoryOpen] = useState(false);
  const [zoomState, setZoomState] = useState<{ url: string; title: string } | null>(null);

  // Check server-configured image provider capability (non-sensitive status only)
  useEffect(() => {
    fetch('/api/image-provider')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ImageProviderStatus | null) => {
        if (data && typeof data.cloudflareConfigured === 'boolean') {
          setProviderStatus(data);
        }
      })
      .catch(() => {
        // Keep default status on network error
      });
  }, []);

  // Support ?autostart=1 to preview the completed sample arrangement quickly
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setActiveSession(DEMO_REFERENCE_SESSION);
      setHistory((prev) => addSessionHistory(prev, DEMO_REFERENCE_SESSION));
      setStep('result');
      setMaxReachedStep(3);
    }
  }, []);

  const advanceToStep = (next: WizardStep) => {
    setStep(next);
    setMaxReachedStep((prev) => Math.max(prev, stepToIndex(next)));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToFlowers = () => {
    const check = validateVaseStep(vasePhotos);
    if (!check.valid) {
      setValidationError(check.message);
      return;
    }
    setValidationError(null);
    advanceToStep('flowers');
  };

  const runAnalysis = async (currentVases = vasePhotos, currentFlowers = flowerInputs) => {
    setIsAnalyzing(true);
    setApiError(null);
    setAnalysis(null);

    try {
      const encodedVases = await Promise.all(
        currentVases.map(async (v) => {
          const { base64Data, mimeType } = await ensurePhotoBase64(v);
          return { id: v.id, base64Data, mimeType };
        })
      );

      const encodedFlowers = await Promise.all(
        currentFlowers.map(async (f) => {
          const { base64Data, mimeType } = await ensurePhotoBase64(f.photo);
          return {
            id: f.id,
            base64Data,
            mimeType,
            stemCount: f.stemCount,
            label: f.label,
          };
        })
      );

      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vaseImages: encodedVases,
          flowerImages: encodedFlowers,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.analysis) {
        throw new Error(data.error || 'Không thể phân tích ảnh bình và hoa lúc này.');
      }

      setAnalysis(data.analysis as AnalysisResult);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Lỗi kết nối khi phân tích ảnh. Ảnh của bạn vẫn được giữ nguyên.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleStartAnalyze = () => {
    const vaseCheck = validateVaseStep(vasePhotos);
    if (!vaseCheck.valid) {
      setValidationError(vaseCheck.message);
      setStep('vase');
      return;
    }
    const flowerCheck = validateFlowerStep(flowerInputs);
    if (!flowerCheck.valid) {
      setValidationError(flowerCheck.message);
      return;
    }
    setValidationError(null);
    advanceToStep('confirm');
    void runAnalysis();
  };

  const renderArrangementImage = async (params: {
    vases: UploadedPhoto[];
    flowers: FlowerInput[];
    verifiedAnalysis: AnalysisResult;
    plan: ArrangementPlan;
    occ: OccasionStyle;
    loc: PlacementLocation;
    variationSeed: number;
    providerOverride?: ImageProvider;
  }): Promise<{
    imageUrl: string | null;
    error: string | null;
    code: SessionResult['imageErrorCode'];
    providerUsed: 'cloudflare' | 'gemini' | null;
    modelUsed: string | null;
  }> => {
    const requestedProvider = params.providerOverride ?? imageProvider;
    const resolvedProvider = selectActiveImageProvider(
      requestedProvider,
      providerStatus.cloudflareConfigured
    );
    // FLUX.2 on Cloudflare Workers AI enforces <= 512x512 per reference image
    const refMaxDimension = resolvedProvider === 'cloudflare' ? 512 : 1024;

    try {
      const encodedVases = await Promise.all(
        params.vases.map(async (v) => {
          const { base64Data, mimeType } = await ensurePhotoBase64(v, refMaxDimension);
          return { id: v.id, base64Data, mimeType };
        })
      );

      const encodedFlowers = await Promise.all(
        params.flowers.map(async (f) => {
          const { base64Data, mimeType } = await ensurePhotoBase64(f.photo, refMaxDimension);
          return { id: f.id, base64Data, mimeType, stemCount: f.stemCount, label: f.label };
        })
      );

      const response = await fetch('/api/render-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vaseImages: encodedVases,
          flowerImages: encodedFlowers,
          analysis: params.verifiedAnalysis,
          plan: params.plan,
          occasion: params.occ,
          placement: params.loc,
          variationSeed: params.variationSeed,
          provider: requestedProvider,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.imageUrl) {
        return {
          imageUrl: null,
          error: data.error || 'Chưa tạo được ảnh mô phỏng trong lượt này.',
          code: data.code || 'GENERATION_FAILED',
          providerUsed: null,
          modelUsed: null,
        };
      }

      return {
        imageUrl: data.imageUrl as string,
        error: null,
        code: null,
        providerUsed: (data.providerUsed as 'cloudflare' | 'gemini' | undefined) ?? resolvedProvider,
        modelUsed: typeof data.modelUsed === 'string' ? data.modelUsed : null,
      };
    } catch {
      return {
        imageUrl: null,
        error: 'Mất kết nối mạng khi tạo ảnh mô phỏng. Bạn có thể nhấn "Tạo lại" để thử lại.',
        code: 'NETWORK',
        providerUsed: null,
        modelUsed: null,
      };
    }
  };

  const handleConfirmAndGenerate = async () => {
    if (!analysis) return;
    setIsGenerating(true);
    setApiError(null);
    setGenerationStage('Bước 1/2: Đang lên kế hoạch kiểu cắm & viết hướng dẫn chi tiết...');

    try {
      const planRes = await fetch('/api/plan-and-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis,
          occasion,
          placement,
        }),
      });

      const planData = await planRes.json();
      if (!planRes.ok || !planData.plan || !planData.guide) {
        throw new Error(planData.error || 'Không thể lập kế hoạch cắm hoa lúc này.');
      }

      const plan = planData.plan as ArrangementPlan;
      const guide = planData.guide as ArrangementGuide;

      setGenerationStage(
        'Bước 2/2: Đang mô phỏng bình hoa hoàn chỉnh từ đúng ảnh bình và hoa thật...'
      );

      const renderResult = await renderArrangementImage({
        vases: vasePhotos,
        flowers: flowerInputs,
        verifiedAnalysis: analysis,
        plan,
        occ: occasion,
        loc: placement,
        variationSeed: 0,
      });

      const newSession: SessionResult = {
        id: `arr-${Date.now()}`,
        createdAt: new Date().toISOString(),
        vasePhotos: [...vasePhotos],
        flowerInputs: [...flowerInputs],
        occasion,
        placement,
        analysis,
        plan,
        guide,
        resultImageUrl: renderResult.imageUrl,
        imageError: renderResult.error,
        imageErrorCode: renderResult.code,
        imageProviderUsed: renderResult.providerUsed,
        imageModelUsed: renderResult.modelUsed,
      };

      setVariationCount(0);
      setActiveSession(newSession);
      setHistory((prev) => addSessionHistory(prev, newSession));
      advanceToStep('result');
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo mẫu cắm hoa lúc này. Vui lòng nhấn thử lại.'
      );
    } finally {
      setIsGenerating(false);
      setGenerationStage('');
    }
  };

  const handleRegenerateImage = async (overrideProvider?: 'cloudflare' | 'gemini') => {
    if (!activeSession || isRegeneratingImage) return;
    if (overrideProvider) {
      setImageProvider(overrideProvider);
    }
    setIsRegeneratingImage(true);
    const nextSeed = variationCount + 1;

    try {
      const renderResult = await renderArrangementImage({
        vases: activeSession.vasePhotos,
        flowers: activeSession.flowerInputs,
        verifiedAnalysis: activeSession.analysis,
        plan: activeSession.plan,
        occ: activeSession.occasion,
        loc: activeSession.placement,
        variationSeed: nextSeed,
        providerOverride: overrideProvider,
      });

      const updated: SessionResult = {
        ...activeSession,
        resultImageUrl: renderResult.imageUrl ?? activeSession.resultImageUrl,
        imageError: renderResult.error,
        imageErrorCode: renderResult.code,
        imageProviderUsed: renderResult.providerUsed ?? activeSession.imageProviderUsed,
        imageModelUsed: renderResult.modelUsed ?? activeSession.imageModelUsed,
        isDemoSample: renderResult.imageUrl ? false : activeSession.isDemoSample,
      };

      setVariationCount(nextSeed);
      setActiveSession(updated);
      setHistory((prev) => addSessionHistory(prev, updated));
    } finally {
      setIsRegeneratingImage(false);
    }
  };

  const handleStartNew = () => {
    setVasePhotos([]);
    setFlowerInputs([]);
    setOccasion('phong-khach');
    setPlacement('ban-tra');
    setAnalysis(null);
    setActiveSession(null);
    setValidationError(null);
    setApiError(null);
    setStep('vase');
    setMaxReachedStep(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDemoResult = () => {
    setActiveSession(DEMO_REFERENCE_SESSION);
    setHistory((prev) => addSessionHistory(prev, DEMO_REFERENCE_SESSION));
    setStep('result');
    setMaxReachedStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectHistorySession = (session: SessionResult) => {
    setActiveSession(session);
    setVasePhotos(session.vasePhotos);
    setFlowerInputs(session.flowerInputs);
    setOccasion(session.occasion);
    setPlacement(session.placement);
    setAnalysis(session.analysis);
    setStep('result');
    setMaxReachedStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteHistorySession = (id: string) => {
    setHistory((prev) => removeSessionHistory(prev, id));
    if (activeSession?.id === id) {
      setActiveSession(null);
      setStep('vase');
      setMaxReachedStep(0);
    }
  };

  const handleUpdateVaseAnalysis = (patch: Partial<VaseAnalysis>) => {
    setAnalysis((prev) => (prev ? { ...prev, vase: { ...prev.vase, ...patch } } : prev));
  };

  const handleUpdateFlowerAnalysis = (id: string, patch: Partial<FlowerAnalysis>) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            flowers: prev.flowers.map((f) => (f.id === id ? { ...f, ...patch } : f)),
          }
        : prev
    );
  };

  const showMobileBottomBar =
    step === 'vase' ||
    step === 'flowers' ||
    (step === 'confirm' && Boolean(analysis) && !isAnalyzing && !isGenerating);

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F7F8F6] text-[#1C231E]">
      <TopBar
        historyCount={history.length}
        onOpenHistory={() => setHistoryOpen(true)}
        onStartNew={handleStartNew}
        showNewButton={step !== 'vase' || vasePhotos.length > 0}
      />

      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 ${
          showMobileBottomBar ? 'pb-24 lg:pb-12' : 'pb-12'
        }`}
      >
        <StepProgress
          currentStep={step}
          maxReachedStep={maxReachedStep}
          disabled={isAnalyzing || isGenerating}
          onSelectStep={(target) => {
            setValidationError(null);
            setStep(target);
          }}
        />

        <div className="pt-2">
          {step === 'vase' && (
            <VaseStep
              vasePhotos={vasePhotos}
              validationError={validationError}
              onAddPhotos={(photos) => {
                setValidationError(null);
                setVasePhotos((prev) => [...prev, ...photos].slice(0, 3));
              }}
              onRemovePhoto={(id) =>
                setVasePhotos((prev) => prev.filter((item) => item.id !== id))
              }
              onLoadSampleVase={() => {
                setValidationError(null);
                setVasePhotos([createSampleVasePhoto()]);
              }}
              onOpenDemoResult={handleOpenDemoResult}
              onNext={handleGoToFlowers}
            />
          )}

          {step === 'flowers' && (
            <FlowerStep
              vasePhotos={vasePhotos}
              flowerInputs={flowerInputs}
              occasion={occasion}
              placement={placement}
              validationError={validationError}
              onAddFlowers={(newItems) => {
                setValidationError(null);
                setFlowerInputs((prev) => [...prev, ...newItems].slice(0, 8));
              }}
              onUpdateFlowerCount={(id, count) => {
                setValidationError(null);
                setFlowerInputs((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, stemCount: count } : item))
                );
              }}
              onRemoveFlower={(id) =>
                setFlowerInputs((prev) => prev.filter((item) => item.id !== id))
              }
              onLoadSampleFlowers={() => {
                setValidationError(null);
                setFlowerInputs(createSampleFlowerInputs());
              }}
              onChangeOccasion={setOccasion}
              onChangePlacement={setPlacement}
              onBack={() => {
                setValidationError(null);
                setStep('vase');
              }}
              onNext={handleStartAnalyze}
            />
          )}

          {step === 'confirm' && (
            <ConfirmStep
              vasePhotos={vasePhotos}
              flowerInputs={flowerInputs}
              occasion={occasion}
              placement={placement}
              analysis={analysis}
              imageProvider={imageProvider}
              providerStatus={providerStatus}
              onChangeImageProvider={setImageProvider}
              isAnalyzing={isAnalyzing}
              isGenerating={isGenerating}
              generationStage={generationStage}
              errorMessage={apiError}
              onRetryAnalyze={() => void runAnalysis()}
              onUpdateVase={handleUpdateVaseAnalysis}
              onUpdateFlower={handleUpdateFlowerAnalysis}
              onGoToVase={() => setStep('vase')}
              onGoToFlowers={() => setStep('flowers')}
              onConfirmAndGenerate={() => void handleConfirmAndGenerate()}
            />
          )}

          {step === 'result' && activeSession && (
            <ResultStep
              session={activeSession}
              imageProvider={imageProvider}
              providerStatus={providerStatus}
              isRegeneratingImage={isRegeneratingImage}
              onRegenerateImage={(override) => void handleRegenerateImage(override)}
              onStartNew={handleStartNew}
              onOpenZoom={(url, title) => setZoomState({ url, title })}
            />
          )}
        </div>
      </main>

      {/* Mobile thumb-zone sticky primary CTA bar (compact height <= 68px so TopBar + BottomBar stay under 15% of 844px mobile viewport) */}
      {showMobileBottomBar && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E3E6E0] px-4 pt-2.5 pb-safe">
          {step === 'vase' && (
            <button
              type="button"
              onClick={handleGoToFlowers}
              className={`w-full min-h-[48px] px-5 rounded-2xl font-semibold text-base active:scale-[0.99] transition-all flex items-center justify-center gap-2 ${
                vasePhotos.length > 0
                  ? 'bg-[#1F5E43] text-white'
                  : 'bg-[#E4E9E0] text-[#424E45]'
              }`}
            >
              <span>Tiếp tục: Thêm hoa</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          {step === 'flowers' && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setValidationError(null);
                  setStep('vase');
                }}
                aria-label="Quay lại bước thêm bình"
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-[#EFF2EC] text-[#1C231E] flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleStartAnalyze}
                className={`flex-1 min-h-[48px] px-5 rounded-2xl font-semibold text-base active:scale-[0.99] transition-all flex items-center justify-center gap-2 ${
                  flowerInputs.length > 0
                    ? 'bg-[#1F5E43] text-white'
                    : 'bg-[#E4E9E0] text-[#424E45]'
                }`}
              >
                <span>Phân tích bình &amp; hoa</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}

          {step === 'confirm' && analysis && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStep('flowers')}
                aria-label="Quay lại bước thêm hoa"
                className="min-h-[48px] min-w-[48px] px-3.5 rounded-2xl bg-[#EFF2EC] text-[#1C231E] flex items-center justify-center shrink-0"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmAndGenerate()}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#1F5E43] text-white font-semibold text-base active:scale-[0.99] transition-transform flex items-center justify-center gap-2"
              >
                <Sparkles className="w-5 h-5" aria-hidden="true" />
                <span>Tạo ảnh mẫu &amp; hướng dẫn</span>
              </button>
            </div>
          )}
        </div>
      )}

      <ImageLightbox
        imageUrl={zoomState?.url ?? null}
        title={zoomState?.title ?? ''}
        onClose={() => setZoomState(null)}
      />

      <HistoryDrawer
        open={historyOpen}
        history={history}
        activeSessionId={activeSession?.id ?? null}
        onClose={() => setHistoryOpen(false)}
        onSelectSession={handleSelectHistorySession}
        onDeleteSession={handleDeleteHistorySession}
        onOpenDemoSample={handleOpenDemoResult}
      />
    </div>
  );
}
