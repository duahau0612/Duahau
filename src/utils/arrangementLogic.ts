import type {
  AnalysisResult,
  ArrangementGuide,
  ArrangementPlan,
  FlowerAnalysis,
  FlowerInput,
  FlowerRole,
  OccasionStyle,
  PlacementLocation,
  SessionResult,
  UploadedPhoto,
  VaseAnalysis,
} from '../types/arrangement';
import { OCCASION_OPTIONS, PLACEMENT_OPTIONS } from '../types/arrangement';

export interface StepValidationResult {
  valid: boolean;
  message: string | null;
}

export function validateVaseStep(vasePhotos: UploadedPhoto[]): StepValidationResult {
  if (!vasePhotos || vasePhotos.length === 0) {
    return {
      valid: false,
      message: 'Vui lòng chụp hoặc chọn ít nhất 1 ảnh chiếc bình trước khi sang bước tiếp theo.',
    };
  }
  return { valid: true, message: null };
}

export function validateFlowerStep(flowerInputs: FlowerInput[]): StepValidationResult {
  if (!flowerInputs || flowerInputs.length === 0) {
    return {
      valid: false,
      message: 'Vui lòng thêm ít nhất 1 loại hoa giả để ứng dụng lên kế hoạch cắm.',
    };
  }

  const missingPhoto = flowerInputs.find((item) => !item.photo || !item.photo.previewUrl);
  if (missingPhoto) {
    return {
      valid: false,
      message: 'Có loại hoa chưa có ảnh. Vui lòng chụp hoặc chọn ảnh cho từng loại hoa.',
    };
  }

  const invalidCount = flowerInputs.find(
    (item) => item.stemCount !== null && (!Number.isInteger(item.stemCount) || item.stemCount < 1 || item.stemCount > 60)
  );
  if (invalidCount) {
    return {
      valid: false,
      message: 'Số cành hoa cần là số nguyên từ 1 đến 60 (hoặc để trống nếu bạn chưa chắc).',
    };
  }

  return { valid: true, message: null };
}

export interface BalanceEvaluation {
  status: 'balanced' | 'too-few' | 'too-many';
  totalStems: number;
  recommendedMin: number;
  recommendedMax: number;
  advisory: string | null;
}

export function evaluateFlowerBalance(
  vase: Pick<VaseAnalysis, 'estimatedHeightCm' | 'mouthWidthCm'>,
  flowers: Array<Pick<FlowerAnalysis, 'stemCount' | 'role'>>
): BalanceEvaluation {
  const totalStems = flowers.reduce((sum, f) => sum + Math.max(1, Math.round(f.stemCount || 1)), 0);
  const mouth = Math.max(4, vase.mouthWidthCm || 10);
  const height = Math.max(10, vase.estimatedHeightCm || 25);

  const recommendedMin = Math.max(3, Math.round(mouth * 0.5 + (height >= 35 ? 2 : 0)));
  const recommendedMax = Math.max(recommendedMin + 6, Math.round(mouth * 1.65 + (height >= 35 ? 4 : 0)));

  if (totalStems < recommendedMin) {
    return {
      status: 'too-few',
      totalStems,
      recommendedMin,
      recommendedMax,
      advisory: `Bình có miệng rộng khoảng ${mouth} cm nhưng hiện mới có ${totalStems} cành (hơi ít so với dáng đầy đặn). Ứng dụng sẽ tự chuyển sang kiểu cắm tối giản thoáng dáng, hoặc bạn có thể thêm 2–3 cành lá đệm nếu muốn bình đầy hơn.`,
    };
  }

  if (totalStems > recommendedMax) {
    return {
      status: 'too-many',
      totalStems,
      recommendedMin,
      recommendedMax,
      advisory: `Tổng ${totalStems} cành khá nhiều so với miệng bình khoảng ${mouth} cm, dễ bị chật cổ bình và nặng đầu. Ứng dụng sẽ ưu tiên chọn số cành vừa đẹp nhất (khoảng ${recommendedMax} cành) và gợi ý để dư phần còn lại.`,
    };
  }

  return {
    status: 'balanced',
    totalStems,
    recommendedMin,
    recommendedMax,
    advisory: null,
  };
}

export function computeCutLengthCm(vaseHeightCm: number, heightRatio: number): number {
  const safeHeight = Math.max(10, Math.min(120, Math.round(vaseHeightCm || 25)));
  const safeRatio = Math.max(0.8, Math.min(2.6, heightRatio || 1.4));
  return Math.round(safeHeight * safeRatio);
}

export function formatHeightRatioDescription(vaseHeightCm: number, heightRatio: number): string {
  const cutCm = computeCutLengthCm(vaseHeightCm, heightRatio);
  const roundedRatio = Math.round(heightRatio * 10) / 10;
  return `Dài gấp ${roundedRatio} lần chiều cao bình (khoảng ${cutCm} cm)`;
}

export function getOccasionLabel(value: OccasionStyle): string {
  return OCCASION_OPTIONS.find((item) => item.value === value)?.label ?? 'Phòng khách';
}

export function getPlacementLabel(value: PlacementLocation): string {
  return PLACEMENT_OPTIONS.find((item) => item.value === value)?.label ?? 'Bàn trà';
}

export function buildStrictImagePrompt(params: {
  vase: VaseAnalysis;
  flowers: FlowerAnalysis[];
  plan: ArrangementPlan;
  occasion: OccasionStyle;
  placement: PlacementLocation;
  variationSeed?: number;
}): string {
  const { vase, flowers, plan, occasion, placement, variationSeed = 0 } = params;

  const flowerLines = plan.placements
    .map((p, index) => {
      const matched = flowers.find((f) => f.id === p.flowerId) ?? flowers[index];
      const visualDetail = matched
        ? `${matched.color}, kích thước bông ${matched.bloomSize}, kiểu dáng ${matched.flowerForm}`
        : p.flowerName;
      return `- Reference Flower #${index + 1} (${p.flowerName}): dùng ĐÚNG ${p.stemsUsed} cành (${visualDetail}). Vị trí: ${p.positionDescription}. Góc nghiêng: ${p.angleDescription}. Chiều cao đạt khoảng ${p.heightRatio}x chiều cao bình.`;
    })
    .join('\n');

  const variationNote =
    variationSeed > 0
      ? `Biến thể bố cục lần ${variationSeed + 1}: điều chỉnh nhẹ góc xoay các bông hoa và độ mở nhánh để tự nhiên hơn nhưng vẫn giữ đúng kiểu cắm "${plan.styleName}" và đúng số lượng từng loại hoa.`
      : 'Bố cục chuẩn cân đối, tự nhiên, hài hòa ngay từ góc nhìn chính diện.';

  return [
    'TẠO ẢNH CHỤP THỰC TẾ BÌNH HOA GIẢ ĐÃ CẮM HOÀN CHỈNH TỪ CÁC ẢNH THAM CHIẾU ĐÍNH KÈM.',
    '',
    'QUY TẮC BẮT BUỘC VỀ ĐỘ GIỐNG THẬT (KHÔNG ĐƯỢC VI PHẠM):',
    '1. GIỮ NGUYÊN 100% CHIẾC BÌNH từ ảnh tham chiếu bình gốc: giữ đúng hình dạng, tỷ lệ cổ và thân bình, màu sắc, hoa văn, độ bóng và chất liệu (' +
      `${vase.shape}, màu ${vase.color}, chất liệu ${vase.material}, họa tiết ${vase.pattern}` +
      '). TUYỆT ĐỐI KHÔNG thay đổi kiểu bình hay biến đổi dáng bình.',
    '2. GIỮ NGUYÊN 100% TỪNG LOẠI HOA từ các ảnh tham chiếu hoa gốc: giữ đúng màu sắc, kiểu cánh hoa, nhụy, lá kèm theo và độ lớn bông hoa thực tế.',
    '3. TUYỆT ĐỐI KHÔNG THÊM bất kỳ loại hoa, cành lá đệm, cỏ khô, nơ, dây ruy băng hay phụ kiện nào không có trong ảnh tham chiếu của người dùng.',
    '4. CHỈ DÙNG ĐÚNG SỐ CÀNH VÀ BỐ CỤC THEO KẾ HOẠCH DƯỚI ĐÂY:',
    `Kiểu cắm tổng thể: ${plan.styleName} (${plan.shapeCategory}).`,
    `Tổng chiều cao cả bình và hoa: khoảng ${plan.totalHeightRatio} lần chiều cao bình (khoảng ${plan.targetHeightCm} cm).`,
    `Phù hợp dịp/phong cách: ${getOccasionLabel(occasion)} · Vị trí đặt: ${getPlacementLabel(placement)}.`,
    flowerLines,
    variationNote,
    '',
    'YÊU CẦU KHUNG HÌNH & ÁNH SÁNG:',
    '- Góc chụp chính diện ngang tầm mắt (straight-on front eye-level view).',
    '- Khung hình dọc 3:4, lấy trọn vẹn 100% từ đáy bình đến ngọn hoa cao nhất, chừa lề thoáng xung quanh, không cắt mất ngọn hoa hay đáy bình.',
    '- Đặt trên mặt bàn gỗ sáng hoặc mặt bàn trung tính sạch sẽ, phông nền tường trơn sáng nhẹ tối giản, không có đồ vật rườm rà xung quanh.',
    '- Ánh sáng tự nhiên ban ngày dịu nhẹ, ảnh chụp chân thực như chụp bằng điện thoại tốt, không hiệu ứng ảo, không chữ hay watermark trên ảnh.',
  ].join('\n');
}

export const DEFAULT_CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';

export const FLUX2_REFERENCE_MODELS = [
  '@cf/black-forest-labs/flux-2-klein-4b',
  '@cf/black-forest-labs/flux-2-klein-9b',
  '@cf/black-forest-labs/flux-2-dev',
] as const;

export const ALLOWED_CLOUDFLARE_IMAGE_MODELS = [
  ...FLUX2_REFERENCE_MODELS,
  '@cf/black-forest-labs/flux-1-schnell',
] as const;

export type CloudflareImageModel = (typeof ALLOWED_CLOUDFLARE_IMAGE_MODELS)[number];
export type CloudflareReferenceModel = (typeof FLUX2_REFERENCE_MODELS)[number];

export function isValidCloudflareAccountId(accountId: string | undefined | null): boolean {
  if (!accountId) return false;
  const trimmed = accountId.trim();
  return /^[a-zA-Z0-9_-]{8,64}$/.test(trimmed);
}

export function resolveCloudflareModel(rawModel: string | undefined | null): CloudflareImageModel {
  const candidate = (rawModel ?? '').trim();
  if ((ALLOWED_CLOUDFLARE_IMAGE_MODELS as readonly string[]).includes(candidate)) {
    return candidate as CloudflareImageModel;
  }
  return DEFAULT_CLOUDFLARE_IMAGE_MODEL;
}

/**
 * Returns an ordered list of multi-reference-capable FLUX.2 models to try.
 * Automatically upgrades text-only flux-1-schnell to FLUX.2 so user vase & flower photos
 * are always sent as visual references (input_image_0..3).
 */
export function resolveReferenceCapableCloudflareModels(
  rawModel: string | undefined | null
): CloudflareReferenceModel[] {
  const candidate = (rawModel ?? '').trim();
  if ((FLUX2_REFERENCE_MODELS as readonly string[]).includes(candidate)) {
    const preferred = candidate as CloudflareReferenceModel;
    return [preferred, ...FLUX2_REFERENCE_MODELS.filter((m) => m !== preferred)];
  }
  return [...FLUX2_REFERENCE_MODELS];
}

export function selectActiveImageProvider(
  requested: 'auto' | 'cloudflare' | 'gemini' | undefined,
  cloudflareConfigured: boolean
): 'cloudflare' | 'gemini' {
  if (requested === 'cloudflare') return 'cloudflare';
  if (requested === 'gemini') return 'gemini';
  return cloudflareConfigured ? 'cloudflare' : 'gemini';
}

export function buildCloudflareFluxPrompt(params: {
  vase: VaseAnalysis;
  flowers: FlowerAnalysis[];
  plan: ArrangementPlan;
  occasion: OccasionStyle;
  placement: PlacementLocation;
  referencedFlowerCount: number;
  supportsReferenceImages?: boolean;
  variationSeed?: number;
}): string {
  const {
    vase,
    flowers,
    plan,
    occasion,
    placement,
    referencedFlowerCount,
    supportsReferenceImages = true,
    variationSeed = 0,
  } = params;

  const flowerLines = plan.placements.map((p, index) => {
    const matched = flowers.find((f) => f.id === p.flowerId) ?? flowers[index];
    const refTag =
      supportsReferenceImages && index < referencedFlowerCount ? ` from image ${index + 1}` : '';
    const visualSpec = matched
      ? `${matched.color}, bloom size ${matched.bloomSize}, ${matched.flowerForm}`
      : p.flowerName;
    return `${p.stemsUsed} stems of ${p.flowerName}${refTag} (${visualSpec}), placed ${p.positionDescription}, angled ${p.angleDescription}`;
  });

  const variationLine =
    variationSeed > 0
      ? `Natural variation #${variationSeed + 1}: gently rotate blooms while keeping the exact same vase, exact same flower species/colors, and exact same stem count.`
      : 'Balanced, natural front-facing arrangement.';

  const planEnglishPrompt =
    typeof plan.englishVisualPrompt === 'string' ? plan.englishVisualPrompt.trim() : '';

  const rawPrompt =
    supportsReferenceImages && planEnglishPrompt.length >= 40
      ? `${planEnglishPrompt} ${variationLine}`
      : supportsReferenceImages
        ? [
            'Photorealistic straight-on front eye-level studio photo of a completed artificial flower arrangement.',
            `Keep the EXACT vase from image 0 unchanged (${vase.shape}, color ${vase.color}, ${vase.material}, ${vase.pattern}) — never substitute a glass vase or different material.`,
            'Insert EVERY flower and foliage stem INSIDE the mouth of the vase (do NOT lay any leaves or stems on the table), using ONLY the exact artificial flowers from the reference images without adding any extra flowers, colors, ribbons, or accessories:',
            flowerLines.join('; ') + '.',
            `Style: ${plan.styleName} (${plan.shapeCategory}), total height ~${plan.totalHeightRatio}x vase height, for ${getOccasionLabel(occasion)} on ${getPlacementLabel(placement)}.`,
            variationLine,
            'Full vertical 3:4 portrait showing 100% of the entire vase from bottom base to highest flower tip on a clean light wood table against a plain soft off-white wall, soft natural daylight, no text.',
          ].join(' ')
        : [
            'Photorealistic straight-on front eye-level home studio photo of a completed artificial flower arrangement.',
            `Vase: ${vase.shape}, color ${vase.color}, material ${vase.material}, pattern ${vase.pattern}, height about ${vase.estimatedHeightCm}cm.`,
            `Only these exact artificial flowers inside (no extra unmentioned flowers or ribbons): ${flowerLines.join('; ')}.`,
            `Arrangement style: ${plan.styleName} (${plan.shapeCategory}), total height ~${plan.totalHeightRatio}x vase height, suited for ${getOccasionLabel(occasion)} placed on ${getPlacementLabel(placement)}.`,
            variationLine,
            'Entire vase and all flowers fully visible with clean margin, resting on a simple light neutral wooden table against a plain bright off-white wall, soft natural daylight, crisp focus, no text.',
          ].join(' ');

  // Cloudflare Workers AI enforces max 2048 chars on prompt
  return rawPrompt.length > 2000 ? `${rawPrompt.slice(0, 1997)}...` : rawPrompt;
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeRole(role: unknown): FlowerRole {
  if (role === 'chinh' || role === 'phu' || role === 'la-dem' || role === 'tao-dang') {
    return role;
  }
  return 'chinh';
}

export function normalizeAnalysisPayload(
  raw: Record<string, unknown>,
  flowerInputs: FlowerInput[]
): AnalysisResult {
  const rawVase = (raw.vase ?? {}) as Record<string, unknown>;
  const vase: VaseAnalysis = {
    shape: String(rawVase.shape || 'Bình dáng cổ điển cân đối').trim(),
    estimatedHeightCm: clampNumber(rawVase.estimatedHeightCm, 26, 8, 120),
    mouthWidthCm: clampNumber(rawVase.mouthWidthCm, 10, 3, 50),
    color: String(rawVase.color || 'Trung tính sáng').trim(),
    material: String(rawVase.material || 'Gốm sứ').trim(),
    pattern: String(rawVase.pattern || 'Trơn nhẹ').trim(),
    stabilityNote: String(rawVase.stabilityNote || 'Đế bình khá vững, nên lót thêm xốp hoặc sỏi nếu cắm dáng cao.').trim(),
  };

  const rawFlowers = Array.isArray(raw.flowers) ? raw.flowers : [];
  const flowers: FlowerAnalysis[] = flowerInputs.map((input, idx) => {
    const matched =
      (rawFlowers.find((item) => (item as Record<string, unknown>)?.id === input.id) as
        | Record<string, unknown>
        | undefined) ?? (rawFlowers[idx] as Record<string, unknown> | undefined) ?? {};

    const detectedCount = clampNumber(matched.detectedStemCount ?? matched.stemCount, 3, 1, 60);
    const hasUserCount = input.stemCount !== null && Number.isInteger(input.stemCount) && input.stemCount > 0;

    return {
      id: input.id,
      name: String(matched.name || input.label || `Loại hoa ${idx + 1}`).trim(),
      color: String(matched.color || 'Tự nhiên theo ảnh').trim(),
      bloomSize: String(matched.bloomSize || 'Cỡ vừa').trim(),
      flowerForm: String(matched.flowerForm || 'Cành hoa giả có lá').trim(),
      estimatedStemLengthCm: clampNumber(matched.estimatedStemLengthCm, 45, 15, 130),
      role: normalizeRole(matched.role),
      stemCount: hasUserCount ? (input.stemCount as number) : detectedCount,
      stemCountWasEstimated: !hasUserCount,
    };
  });

  const rawIssues = Array.isArray(raw.qualityIssues) ? raw.qualityIssues : [];
  const qualityIssues = rawIssues
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      targetType: item.targetType === 'vase' ? ('vase' as const) : ('flower' as const),
      targetId: String(item.targetId || `item-${idx}`),
      targetLabel: String(item.targetLabel || (item.targetType === 'vase' ? 'Ảnh bình' : 'Ảnh hoa')),
      severity: item.severity === 'error' ? ('error' as const) : ('warning' as const),
      issue: String(item.issue || 'Ảnh hơi thiếu sáng hoặc chưa rõ nét').trim(),
      suggestion: String(item.suggestion || 'Hãy chụp lại nơi đủ sáng trên nền trơn.').trim(),
    }));

  const balance = evaluateFlowerBalance(vase, flowers);
  const rawBalanceWarning = typeof raw.balanceWarning === 'string' && raw.balanceWarning.trim().length > 0
    ? raw.balanceWarning.trim()
    : null;

  return {
    vase,
    flowers,
    qualityIssues,
    balanceWarning: rawBalanceWarning ?? balance.advisory,
    summaryNote: String(
      raw.summaryNote || 'Vui lòng kiểm tra nhanh thông số bình và số cành hoa trước khi tạo ảnh mẫu.'
    ).trim(),
  };
}

export function normalizePlanAndGuidePayload(
  raw: Record<string, unknown>,
  analysis: AnalysisResult
): { plan: ArrangementPlan; guide: ArrangementGuide } {
  const rawPlan = (raw.plan ?? {}) as Record<string, unknown>;
  const rawGuide = (raw.guide ?? {}) as Record<string, unknown>;
  const vaseHeight = analysis.vase.estimatedHeightCm;

  const rawPlacements = Array.isArray(rawPlan.placements) ? rawPlan.placements : [];
  const placements = analysis.flowers.map((flower, idx) => {
    const matched =
      (rawPlacements.find((p) => (p as Record<string, unknown>)?.flowerId === flower.id) as
        | Record<string, unknown>
        | undefined) ?? (rawPlacements[idx] as Record<string, unknown> | undefined) ?? {};

    const ratioRaw = Number(matched.heightRatio);
    const heightRatio = Number.isFinite(ratioRaw) ? Math.max(0.9, Math.min(2.4, Math.round(ratioRaw * 10) / 10)) : 1.5;
    const stemsUsed = clampNumber(matched.stemsUsed, flower.stemCount, 1, flower.stemCount);

    return {
      flowerId: flower.id,
      flowerName: flower.name,
      stemsUsed,
      role: normalizeRole(matched.role ?? flower.role),
      heightRatio,
      cutLengthCm: computeCutLengthCm(vaseHeight, heightRatio),
      positionDescription: String(matched.positionDescription || 'Cắm cân đối quanh tâm miệng bình').trim(),
      angleDescription: String(matched.angleDescription || 'Nghiêng nhẹ 15–25 độ ra ngoài').trim(),
    };
  });

  const totalRatioRaw = Number(rawPlan.totalHeightRatio);
  const totalHeightRatio = Number.isFinite(totalRatioRaw)
    ? Math.max(1.2, Math.min(2.5, Math.round(totalRatioRaw * 10) / 10))
    : 1.7;

  const plan: ArrangementPlan = {
    styleName: String(rawPlan.styleName || 'Cắm dáng tự nhiên hài hòa').trim(),
    shapeCategory: String(rawPlan.shapeCategory || 'Dáng quạt tỏa mềm').trim(),
    totalHeightRatio,
    targetHeightCm: computeCutLengthCm(vaseHeight, totalHeightRatio),
    adjustmentNote:
      typeof rawPlan.adjustmentNote === 'string' && rawPlan.adjustmentNote.trim().length > 0
        ? rawPlan.adjustmentNote.trim()
        : analysis.balanceWarning,
    compositionSummary: String(
      rawPlan.compositionSummary || 'Tạo khung chiều cao trước, đặt hoa chính làm tâm điểm rồi viền lá đệm che miệng bình.'
    ).trim(),
    englishVisualPrompt:
      typeof rawPlan.englishVisualPrompt === 'string' && rawPlan.englishVisualPrompt.trim().length > 0
        ? rawPlan.englishVisualPrompt.trim()
        : undefined,
    placements,
  };

  const rawPrep = Array.isArray(rawGuide.prepList) ? rawGuide.prepList : [];
  const toolItems = rawPrep
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter((item) => item.category !== 'hoa')
    .map((item) => ({
      name: String(item.name || 'Dụng cụ cắm hoa').trim(),
      detail: String(item.detail || '').trim(),
      category: 'dung-cu' as const,
    }));

  const defaultTools =
    toolItems.length > 0
      ? toolItems
      : [
          { name: 'Xốp cắm hoa khô (xốp cứng)', detail: 'Cắt vừa khít miệng bình để giữ cành chắc', category: 'dung-cu' as const },
          { name: 'Kìm cắt dây kẽm', detail: 'Dùng cắt hoặc gập phần lõi thép trong cành hoa giả', category: 'dung-cu' as const },
          { name: 'Đá cuội hoặc sỏi nhỏ', detail: 'Lót dưới đáy bình giúp bình nặng đáy, không bị đổ', category: 'dung-cu' as const },
        ];

  // Guarantee flower prep counts match plan.placements 1-to-1
  const flowerPrepItems = plan.placements.map((p) => ({
    name: p.flowerName,
    detail: `Dùng ${p.stemsUsed} cành (${p.role === 'chinh' ? 'hoa chính' : p.role === 'la-dem' ? 'lá đệm' : p.role === 'tao-dang' ? 'cành tạo dáng cao' : 'hoa phụ'})`,
    category: 'hoa' as const,
  }));

  const rawSteps = Array.isArray(rawGuide.steps) ? rawGuide.steps : [];
  const steps = rawSteps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      stepNumber: idx + 1,
      title: String(item.title || `Bước ${idx + 1}`).trim(),
      action: String(item.action || '').trim(),
      cutLength: String(item.cutLength || formatHeightRatioDescription(vaseHeight, 1.5)).trim(),
      placement: String(item.placement || 'Giữa miệng bình').trim(),
      tiltAngle: String(item.tiltAngle || 'Nghiêng nhẹ 15–20 độ').trim(),
      tip: String(item.tip || 'Uốn cong nhẹ thân kẽm để cành hoa nhìn mềm mại như hoa thật.').trim(),
    }))
    .filter((s) => s.action.length > 0);

  const rawMistakes = Array.isArray(rawGuide.commonMistakes) ? rawGuide.commonMistakes : [];
  const commonMistakes = rawMistakes
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      problem: String(item.problem || 'Cành hoa bị nghiêng lệch').trim(),
      quickFix: String(item.quickFix || 'Chêm chặt xốp khô quanh cổ bình và cắm sâu cành ít nhất 4–5 cm.').trim(),
    }));

  const rawShaping = Array.isArray(rawGuide.naturalShapingTips) ? rawGuide.naturalShapingTips : [];
  const naturalShapingTips = rawShaping
    .map((tip) => String(tip || '').trim())
    .filter((tip) => tip.length > 0);

  const guide: ArrangementGuide = {
    summaryTitle: String(rawGuide.summaryTitle || `Hướng dẫn cắm ${plan.styleName}`).trim(),
    prepList: [...defaultTools, ...flowerPrepItems],
    steps:
      steps.length > 0
        ? steps
        : [
            {
              stepNumber: 1,
              title: 'Cố định đáy bình và xốp cắm',
              action: 'Cho lớp sỏi nhỏ vào đáy bình rồi nhét chặt miếng xốp cắm hoa khô ngang thấp hơn miệng bình 1 cm.',
              cutLength: 'Không cần cắt hoa ở bước này',
              placement: 'Bên trong lòng và cổ bình',
              tiltAngle: 'Đặt phẳng, khít đều thành bình',
              tip: 'Dán thêm 2 đường băng keo đan chữ thập qua miệng bình nếu miệng rộng.',
            },
          ],
    commonMistakes:
      commonMistakes.length > 0
        ? commonMistakes
        : [
            {
              problem: 'Bình bị nặng đầu, dễ nghiêng đổ',
              quickFix: 'Thêm sỏi hoặc đá sạch xuống đáy bình trước khi đặt xốp, đồng thời hạ thấp nhóm hoa chính gần miệng bình hơn.',
            },
            {
              problem: 'Cành hoa thẳng đơ, nhìn giống hoa nhựa',
              quickFix: 'Dùng tay uốn cong nhẹ phần thân có lõi kẽm theo đường cong chữ S nhẹ và xoay bông hướng tự nhiên ra phía người nhìn.',
            },
          ],
    naturalShapingTips:
      naturalShapingTips.length > 0
        ? naturalShapingTips
        : [
            'Dùng ngón tay vuốt nhẹ các cánh hoa bên ngoài nở xòe tự nhiên thay vì để ép sát nhau.',
            'Bẻ nhẹ cuống lá hướng chếch xuống và tỏa đều quanh cổ bình để che kín phần xốp bên trong.',
          ],
  };

  return { plan, guide };
}

export function addSessionHistory(
  history: SessionResult[],
  entry: SessionResult,
  maxItems = 12
): SessionResult[] {
  const withoutDuplicate = history.filter((item) => item.id !== entry.id);
  return [entry, ...withoutDuplicate].slice(0, maxItems);
}

export function removeSessionHistory(history: SessionResult[], id: string): SessionResult[] {
  return history.filter((item) => item.id !== id);
}

export function formatTimeLabel(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return 'Vừa xong';
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Vừa xong';
  }
}
