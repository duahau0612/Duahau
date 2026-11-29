import type {
  BotanicalFlowerStyle,
  FlowerPlacementPlan,
  FlowerRole,
  FlowerVisualProfile,
  VaseMaterialFinish,
  VaseSilhouette,
  VaseVisualProfile,
} from '../types/arrangement';

export interface StemRenderSlot {
  flowerId: string;
  flowerName: string;
  role: FlowerRole;
  stemIndex: number;
  /** Layer depth from back to front */
  layer: 'back' | 'mid' | 'front';
  /** Horizontal offset relative to vase mouth half-width (-1..1) */
  mouthOffsetNorm: number;
  /** Visible stem height above vase rim as a multiple of vase visual height */
  heightAboveRimRatio: number;
  /** Tilt angle in degrees (negative tilts left, positive tilts right) */
  angleDeg: number;
  /** Natural curve bend (-1..1) */
  curveBend: number;
  /** Mirror horizontally for natural non-identical symmetry */
  flipX: boolean;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const VALID_SILHOUETTES: VaseSilhouette[] = [
  'cylinder',
  'round-belly',
  'tapered-neck',
  'wide-bowl',
  'amphora',
  'bottle',
];

const VALID_FINISHES: VaseMaterialFinish[] = [
  'speckled-ceramic',
  'glossy-ceramic',
  'matte-ceramic',
  'glass',
  'wood-rattan',
  'metal',
];

const VALID_BOTANICAL_STYLES: BotanicalFlowerStyle[] = [
  'poppy-cup',
  'peony-ruffled',
  'rose-spiral',
  'orchid-branch',
  'lily-star',
  'hydrangea-cluster',
  'chrysanthemum-petals',
  'tulip-cup',
  'lotus-pointed',
  'eucalyptus-leaves',
  'fern-greenery',
  'berry-twig',
];

export function normalizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function normalizeVaseProfile(
  raw: Partial<VaseVisualProfile> | null | undefined
): VaseVisualProfile {
  const silhouette = VALID_SILHOUETTES.includes(raw?.silhouette as VaseSilhouette)
    ? (raw!.silhouette as VaseSilhouette)
    : 'tapered-neck';

  const finish = VALID_FINISHES.includes(raw?.finish as VaseMaterialFinish)
    ? (raw!.finish as VaseMaterialFinish)
    : 'matte-ceramic';

  return {
    silhouette,
    primaryHex: normalizeHexColor(raw?.primaryHex, '#DDDAD0'),
    secondaryHex: normalizeHexColor(raw?.secondaryHex, '#BEB9AC'),
    finish,
  };
}

export function normalizeFlowerProfile(
  raw: Partial<FlowerVisualProfile> | null | undefined,
  role: FlowerRole
): FlowerVisualProfile {
  const defaultStyle: BotanicalFlowerStyle =
    role === 'la-dem'
      ? 'eucalyptus-leaves'
      : role === 'tao-dang'
        ? 'orchid-branch'
        : role === 'phu'
          ? 'hydrangea-cluster'
          : 'peony-ruffled';

  const botanicalStyle = VALID_BOTANICAL_STYLES.includes(raw?.botanicalStyle as BotanicalFlowerStyle)
    ? (raw!.botanicalStyle as BotanicalFlowerStyle)
    : defaultStyle;

  const scaleRaw = Number(raw?.bloomScale);
  const bloomScale = Number.isFinite(scaleRaw) ? clamp(scaleRaw, 0.55, 1.55) : 1.0;

  return {
    botanicalStyle,
    petalPrimaryHex: normalizeHexColor(
      raw?.petalPrimaryHex,
      role === 'la-dem' ? '#7E9683' : '#DF9AA4'
    ),
    petalSecondaryHex: normalizeHexColor(
      raw?.petalSecondaryHex,
      role === 'la-dem' ? '#5E7764' : '#B86A77'
    ),
    centerHex: normalizeHexColor(raw?.centerHex, '#D9A74A'),
    stemLeafHex: normalizeHexColor(raw?.stemLeafHex, '#547356'),
    bloomScale,
  };
}

function deterministicJitter(seed: number, idx: number): number {
  const v = Math.sin((seed + 1) * 12.9898 + (idx + 1) * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1; // -1 .. 1
}

function distributeEvenly(count: number, minVal: number, maxVal: number): number[] {
  if (count <= 1) return [0];
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    result.push(minVal + t * (maxVal - minVal));
  }
  return result;
}

/**
 * Generates exact 2D stem render slots for every stem in plan.placements,
 * preserving exact stem counts, height ratios, natural organic curves, and layering.
 */
export function computeArrangementStemSlots(
  placements: FlowerPlacementPlan[],
  variationSeed = 0
): StemRenderSlot[] {
  const slots: StemRenderSlot[] = [];

  for (const placement of placements) {
    const count = Math.max(1, Math.min(20, Math.round(placement.stemsUsed || 1)));
    // Visible height above vase rim = total heightRatio - ~0.68 (portion inside vase)
    const baseVisibleRatio = clamp((placement.heightRatio || 1.5) - 0.62, 0.42, 1.48);

    if (placement.role === 'tao-dang') {
      const angles = distributeEvenly(count, -34, 34);
      const offsets = distributeEvenly(count, -0.46, 0.46);
      for (let i = 0; i < count; i++) {
        const jitter = deterministicJitter(variationSeed, slots.length);
        const angleBase = count === 1 ? (variationSeed % 2 === 0 ? 18 : -18) : angles[i];
        const angle = clamp(angleBase + jitter * 6, -44, 44);
        const heightVar = i === 0 ? 1.06 : 0.92 + jitter * 0.08;
        slots.push({
          flowerId: placement.flowerId,
          flowerName: placement.flowerName,
          role: placement.role,
          stemIndex: i,
          layer: 'back',
          mouthOffsetNorm: clamp(offsets[i] + jitter * 0.08, -0.72, 0.72),
          heightAboveRimRatio: clamp(baseVisibleRatio * heightVar, 0.72, 1.55),
          angleDeg: angle,
          curveBend: (angle >= 0 ? 1 : -1) * (0.45 + Math.abs(jitter) * 0.35),
          flipX: angle > 0,
        });
      }
      continue;
    }

    if (placement.role === 'la-dem') {
      const angles = distributeEvenly(count, -52, 52);
      const offsets = distributeEvenly(count, -0.82, 0.82);
      for (let i = 0; i < count; i++) {
        const jitter = deterministicJitter(variationSeed, slots.length);
        const isMiddle = count >= 3 && i === Math.floor(count / 2);
        const angle = clamp(angles[i] + jitter * 6, -60, 60);
        slots.push({
          flowerId: placement.flowerId,
          flowerName: placement.flowerName,
          role: placement.role,
          stemIndex: i,
          layer: isMiddle ? 'back' : 'mid',
          mouthOffsetNorm: clamp(offsets[i] + jitter * 0.08, -0.9, 0.9),
          heightAboveRimRatio: clamp(
            baseVisibleRatio * (isMiddle ? 1.04 : 0.8 + Math.abs(jitter) * 0.14),
            0.48,
            1.22
          ),
          angleDeg: angle,
          curveBend: (angle >= 0 ? 1 : -1) * (0.35 + Math.abs(jitter) * 0.3),
          flipX: angle > 0,
        });
      }
      continue;
    }

    if (placement.role === 'phu') {
      const angles = distributeEvenly(count, -40, 40);
      const offsets = distributeEvenly(count, -0.7, 0.7);
      for (let i = 0; i < count; i++) {
        const jitter = deterministicJitter(variationSeed, slots.length);
        const angle = clamp(angles[i] + jitter * 7, -46, 46);
        slots.push({
          flowerId: placement.flowerId,
          flowerName: placement.flowerName,
          role: placement.role,
          stemIndex: i,
          layer: 'mid',
          mouthOffsetNorm: clamp(offsets[i] + jitter * 0.09, -0.84, 0.84),
          heightAboveRimRatio: clamp(baseVisibleRatio * (0.88 + jitter * 0.14), 0.54, 1.32),
          angleDeg: angle,
          curveBend: (angle >= 0 ? 1 : -1) * (0.28 + Math.abs(jitter) * 0.28),
          flipX: i % 2 === 1,
        });
      }
      continue;
    }

    // Focal flowers ('chinh'): natural dome / triangular cluster with staggered heights
    const angles = distributeEvenly(count, -30, 30);
    const offsets = distributeEvenly(count, -0.68, 0.68);
    const centerIdx = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const jitter = deterministicJitter(variationSeed, slots.length);
      const distFromCenter = count <= 1 ? 0 : Math.abs(i - centerIdx) / Math.max(1, centerIdx);
      const domeFactor = 1.06 - distFromCenter * 0.28 + (i % 2 === 0 ? 0.05 : -0.05) + jitter * 0.05;
      const angle = clamp(angles[i] + jitter * 5, -36, 36);
      slots.push({
        flowerId: placement.flowerId,
        flowerName: placement.flowerName,
        role: placement.role,
        stemIndex: i,
        layer: distFromCenter < 0.35 ? 'mid' : 'front',
        mouthOffsetNorm: clamp(offsets[i] + jitter * 0.07, -0.78, 0.78),
        heightAboveRimRatio: clamp(baseVisibleRatio * domeFactor, 0.44, 1.24),
        angleDeg: angle,
        curveBend: (angle >= 0 ? 1 : -1) * (0.2 + Math.abs(jitter) * 0.22),
        flipX: i > centerIdx,
      });
    }
  }

  const layerOrder: Record<StemRenderSlot['layer'], number> = { back: 0, mid: 1, front: 2 };
  return slots.sort((a, b) => {
    if (layerOrder[a.layer] !== layerOrder[b.layer]) {
      return layerOrder[a.layer] - layerOrder[b.layer];
    }
    return b.heightAboveRimRatio - a.heightAboveRimRatio;
  });
}
