import type {
  AnalysisResult,
  ArrangementPlan,
  FlowerAnalysis,
  FlowerRole,
  OccasionStyle,
  PlacementLocation,
} from '../types/arrangement.ts';

export interface CloudflareRefFlowerInput {
  id: string;
  base64Data: string;
  mimeType: string;
}

export interface SelectedReferenceSet {
  /** Flowers assigned to input_image_1 .. input_image_3 (max 3 flowers + 1 vase = 4 FLUX.2 slots) */
  refFlowers: Array<{
    slotIndex: number;
    flowerId: string;
    flower: FlowerAnalysis | null;
    image: CloudflareRefFlowerInput;
  }>;
  /** Any additional flower types beyond the 3-image slot limit, carried via exact text description */
  extraFlowers: FlowerAnalysis[];
}

const ROLE_PRIORITY: Record<FlowerRole, number> = {
  chinh: 0,
  'tao-dang': 1,
  phu: 2,
  'la-dem': 3,
};

const ACCOUNT_ID_REGEX = /^[a-f0-9]{16,64}$/i;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_REF_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB safety cap per reference image

/**
 * Validates that a Cloudflare Account ID is strictly hex alphanumeric (16-64 chars)
 * to prevent path traversal or URL manipulation when constructing the Cloudflare API URL.
 */
export function isValidCloudflareAccountId(accountId: string | undefined | null): boolean {
  if (!accountId || typeof accountId !== 'string') return false;
  const trimmed = accountId.trim();
  if (!trimmed || trimmed === 'MY_CLOUDFLARE_ACCOUNT_ID') return false;
  return ACCOUNT_ID_REGEX.test(trimmed);
}

export function isCloudflareConfigured(
  accountId: string | undefined | null,
  apiToken: string | undefined | null
): boolean {
  if (!isValidCloudflareAccountId(accountId)) return false;
  if (!apiToken || typeof apiToken !== 'string') return false;
  const trimmed = apiToken.trim();
  return trimmed.length >= 16 && trimmed !== 'MY_CLOUDFLARE_API_TOKEN';
}

export function sanitizeImageMimeType(mimeType: string | undefined | null): string {
  if (typeof mimeType === 'string') {
    const normalized = mimeType.toLowerCase().trim();
    if (ALLOWED_MIME_TYPES.has(normalized)) return normalized;
  }
  return 'image/jpeg';
}

export function decodeValidatedImageBase64(base64Input: string): Buffer | null {
  if (typeof base64Input !== 'string' || base64Input.trim().length === 0) {
    return null;
  }
  const commaIdx = base64Input.indexOf(',');
  const raw = (commaIdx >= 0 ? base64Input.slice(commaIdx + 1) : base64Input).replace(/\s+/g, '');
  if (!raw || !/^[A-Za-z0-9+/=]+$/.test(raw)) {
    return null;
  }
  const buf = Buffer.from(raw, 'base64');
  if (buf.length < 32 || buf.length > MAX_REF_IMAGE_BYTES) {
    return null;
  }
  return buf;
}

/**
 * Cloudflare FLUX.2 [dev] accepts up to 4 binary reference images:
 * - input_image_0: user's real vase
 * - input_image_1 .. input_image_3: up to 3 flower types prioritized by focal role
 */
export function selectFluxReferenceFlowers(
  flowerImages: CloudflareRefFlowerInput[],
  analysisFlowers: FlowerAnalysis[]
): SelectedReferenceSet {
  const analysisById = new Map(analysisFlowers.map((f) => [f.id, f]));

  const ranked = flowerImages
    .map((img, originalIndex) => {
      const info = analysisById.get(img.id) ?? null;
      const priority = info ? ROLE_PRIORITY[info.role] ?? 2 : 2;
      return { img, info, priority, originalIndex };
    })
    .sort((a, b) => a.priority - b.priority || a.originalIndex - b.originalIndex);

  const selected = ranked.slice(0, 3);
  const selectedIds = new Set(selected.map((item) => item.img.id));

  const refFlowers = selected.map((item, idx) => ({
    slotIndex: idx + 1,
    flowerId: item.img.id,
    flower: item.info,
    image: item.img,
  }));

  const extraFlowers = analysisFlowers.filter((f) => !selectedIds.has(f.id));
  return { refFlowers, extraFlowers };
}

const OCCASION_EN: Record<OccasionStyle, string> = {
  'phong-khach': 'elegant living room centerpiece',
  tet: 'festive Lunar New Year celebration',
  'ban-tho': 'serene symmetrical altar display',
  'hien-dai': 'clean modern minimalist interior',
  'co-dien': 'warm classic traditional style',
  'toi-gian': 'airy sculptural minimalist ikebana-inspired style',
};

const PLACEMENT_EN: Record<PlacementLocation, string> = {
  'ban-tra': 'light oak coffee table',
  'ban-an': 'warm wood dining table',
  'ban-tho': 'polished dark wood console table',
  'ke-tivi': 'clean neutral sideboard shelf',
  'goc-phong': 'minimalist ceramic plinth',
  'quay-le-tan': 'clean studio desk',
};

/**
 * Builds a strict English studio photography prompt for Cloudflare FLUX.2 [dev]
 * that maps input_image_0 (real vase) and input_image_1..3 (real artificial flowers)
 * directly to the Step 3 arrangement plan without adding unprovided flowers or room clutter.
 */
export function buildFluxMultiRefPrompt(params: {
  analysis: AnalysisResult;
  plan: ArrangementPlan;
  occasion: OccasionStyle;
  placement: PlacementLocation;
  refSet: SelectedReferenceSet;
  variationSeed?: number;
}): string {
  const { analysis, plan, occasion, placement, refSet, variationSeed = 0 } = params;
  const placementById = new Map(plan.placements.map((p) => [p.flowerId, p]));

  const flowerLines = refSet.refFlowers.map((ref) => {
    const pl = placementById.get(ref.flowerId);
    const stems = pl?.stemsUsed ?? ref.flower?.stemCount ?? 3;
    const name = ref.flower?.name ?? pl?.flowerName ?? `flower ${ref.slotIndex}`;
    const color = ref.flower?.color ? `, color ${ref.flower.color}` : '';
    const pos = pl?.positionDescription ? `; placement: ${pl.positionDescription}` : '';
    return `- From input image ${ref.slotIndex} (${name}${color}): use exactly ${stems} stems, preserving exact petal shape, color, bloom size, and attached leaves${pos}.`;
  });

  for (const extra of refSet.extraFlowers) {
    const pl = placementById.get(extra.id);
    const stems = pl?.stemsUsed ?? extra.stemCount;
    flowerLines.push(
      `- Also include exactly ${stems} stems of ${extra.name} (${extra.color}, ${extra.flowerForm})${
        pl?.positionDescription ? `; placement: ${pl.positionDescription}` : ''
      }.`
    );
  }

  const variationCue =
    variationSeed > 0
      ? ` Subtle fresh variation #${variationSeed}: gently adjust stem arch angles and bloom rotation while keeping the exact same vase, exact same flowers, and exact stem counts.`
      : '';

  return [
    'Studio product photograph of a completed artificial flower arrangement.',
    `VASE FIDELITY: Use the EXACT vase from input image 0 (${analysis.vase.shape}, ${analysis.vase.color}, ${analysis.vase.material}, ${analysis.vase.pattern}). Preserve its exact silhouette, proportions, surface texture, speckles/pattern, and exact color. Do NOT change the vase shape or material.`,
    'FLOWER FIDELITY: Arrange ONLY the exact artificial flowers and foliage shown in the other input reference images into the vase from input image 0:',
    ...flowerLines,
    `ARRANGEMENT COMPOSITION: Style "${plan.styleName}" (${OCCASION_EN[occasion] ?? 'living room'}). Total arrangement height is ${plan.totalHeightRatio} times the vase height (~${plan.targetHeightCm} cm). ${plan.compositionSummary}`,
    'STRICT EXCLUSIONS: Do NOT add any extra flower species, extra filler branches, ribbons, bows, or decorative props not provided in the reference images. Completely remove all messy room backgrounds, chairs, business cards, hands, or tables from the original reference photos.',
    `SETTING & CAMERA: Place the finished vase centered on a clean ${PLACEMENT_EN[placement] ?? 'light oak table'} against a plain, softly lit warm cream studio wall. Straight-on front eye-level camera angle, full vertical 3:4 framing with generous margin so the entire vase from base to top-most bloom is completely visible, natural daylight, realistic soft contact shadow, crisp photographic detail.${variationCue}`,
  ].join('\n');
}

export function clampVariationSeed(seed: unknown): number {
  const num = typeof seed === 'number' ? Math.floor(seed) : 0;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(999999, num);
}
