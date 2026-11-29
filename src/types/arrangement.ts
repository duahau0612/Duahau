export type WizardStep = 'vase' | 'flowers' | 'confirm' | 'result';

export type OccasionStyle =
  | 'phong-khach'
  | 'tet'
  | 'ban-tho'
  | 'hien-dai'
  | 'co-dien'
  | 'toi-gian';

export type PlacementLocation =
  | 'ban-tra'
  | 'ban-an'
  | 'ban-tho'
  | 'ke-tivi'
  | 'goc-phong'
  | 'quay-le-tan';

export interface UploadedPhoto {
  id: string;
  previewUrl: string;
  base64Data?: string;
  mimeType: string;
  fileName: string;
  sizeBytes?: number;
  isAssetUrl?: boolean;
}

export interface FlowerInput {
  id: string;
  photo: UploadedPhoto;
  stemCount: number | null;
  label?: string;
}

export interface ImageQualityIssue {
  targetType: 'vase' | 'flower';
  targetId: string;
  targetLabel: string;
  severity: 'error' | 'warning';
  issue: string;
  suggestion: string;
}

export type VaseSilhouette =
  | 'cylinder'
  | 'round-belly'
  | 'tapered-neck'
  | 'wide-bowl'
  | 'amphora'
  | 'bottle';

export type VaseMaterialFinish =
  | 'speckled-ceramic'
  | 'glossy-ceramic'
  | 'matte-ceramic'
  | 'glass'
  | 'wood-rattan'
  | 'metal';

export interface VaseVisualProfile {
  silhouette: VaseSilhouette;
  primaryHex: string;
  secondaryHex: string;
  finish: VaseMaterialFinish;
}

export interface VaseAnalysis {
  shape: string;
  estimatedHeightCm: number;
  mouthWidthCm: number;
  color: string;
  material: string;
  pattern: string;
  stabilityNote: string;
  visualProfile?: VaseVisualProfile;
}

export type FlowerRole = 'chinh' | 'phu' | 'la-dem' | 'tao-dang';

export type BotanicalFlowerStyle =
  | 'poppy-cup'
  | 'peony-ruffled'
  | 'rose-spiral'
  | 'orchid-branch'
  | 'lily-star'
  | 'hydrangea-cluster'
  | 'chrysanthemum-petals'
  | 'tulip-cup'
  | 'lotus-pointed'
  | 'eucalyptus-leaves'
  | 'fern-greenery'
  | 'berry-twig';

export interface FlowerVisualProfile {
  botanicalStyle: BotanicalFlowerStyle;
  petalPrimaryHex: string;
  petalSecondaryHex: string;
  centerHex: string;
  stemLeafHex: string;
  bloomScale: number;
}

export interface FlowerAnalysis {
  id: string;
  name: string;
  color: string;
  bloomSize: string;
  flowerForm: string;
  estimatedStemLengthCm: number;
  role: FlowerRole;
  stemCount: number;
  stemCountWasEstimated: boolean;
  visualProfile?: FlowerVisualProfile;
}

export interface AnalysisResult {
  vase: VaseAnalysis;
  flowers: FlowerAnalysis[];
  qualityIssues: ImageQualityIssue[];
  balanceWarning: string | null;
  summaryNote: string;
}

export interface FlowerPlacementPlan {
  flowerId: string;
  flowerName: string;
  stemsUsed: number;
  role: FlowerRole;
  heightRatio: number;
  cutLengthCm: number;
  positionDescription: string;
  angleDescription: string;
}

export interface ArrangementPlan {
  styleName: string;
  shapeCategory: string;
  totalHeightRatio: number;
  targetHeightCm: number;
  adjustmentNote: string | null;
  compositionSummary: string;
  englishVisualPrompt?: string;
  placements: FlowerPlacementPlan[];
}

export interface PrepItem {
  name: string;
  detail: string;
  category: 'dung-cu' | 'hoa';
}

export interface GuideStep {
  stepNumber: number;
  title: string;
  action: string;
  cutLength: string;
  placement: string;
  tiltAngle: string;
  tip: string;
}

export interface CommonMistake {
  problem: string;
  quickFix: string;
}

export interface ArrangementGuide {
  summaryTitle: string;
  prepList: PrepItem[];
  steps: GuideStep[];
  commonMistakes: CommonMistake[];
  naturalShapingTips: string[];
}

export type ImageProvider = 'auto' | 'cloudflare' | 'gemini';

export interface ImageProviderStatus {
  cloudflareConfigured: boolean;
  cloudflareModel: string;
  defaultProvider: 'cloudflare' | 'gemini';
}

export interface SessionResult {
  id: string;
  createdAt: string;
  vasePhotos: UploadedPhoto[];
  flowerInputs: FlowerInput[];
  occasion: OccasionStyle;
  placement: PlacementLocation;
  analysis: AnalysisResult;
  plan: ArrangementPlan;
  guide: ArrangementGuide;
  resultImageUrl: string | null;
  imageError: string | null;
  imageErrorCode?:
    | 'BILLING_REQUIRED'
    | 'CLOUDFLARE_NOT_CONFIGURED'
    | 'CLOUDFLARE_AUTH_ERROR'
    | 'RATE_LIMIT'
    | 'NETWORK'
    | 'GENERATION_FAILED'
    | null;
  imageProviderUsed?: 'cloudflare' | 'gemini' | null;
  imageModelUsed?: string | null;
  isDemoSample?: boolean;
}

export interface OptionMeta<T extends string> {
  value: T;
  label: string;
  hint: string;
}

export const OCCASION_OPTIONS: OptionMeta<OccasionStyle>[] = [
  { value: 'phong-khach', label: 'Phòng khách', hint: 'Hài hòa, tiếp khách sang trọng' },
  { value: 'tet', label: 'Ngày Tết', hint: 'Sum vầy, rực rỡ đón xuân' },
  { value: 'ban-tho', label: 'Bàn thờ', hint: 'Trang nghiêm, cân đối hai bên' },
  { value: 'hien-dai', label: 'Hiện đại', hint: 'Gọn gàng, đường nét thoáng' },
  { value: 'co-dien', label: 'Cổ điển', hint: 'Đầy đặn, ấm áp truyền thống' },
  { value: 'toi-gian', label: 'Tối giản', hint: 'Ít cành, nhấn dáng thanh thoát' },
];

export const PLACEMENT_OPTIONS: OptionMeta<PlacementLocation>[] = [
  { value: 'ban-tra', label: 'Bàn trà', hint: 'Nhìn được nhiều mặt, vừa tầm mắt' },
  { value: 'ban-an', label: 'Bàn ăn', hint: 'Không quá cao gây chắn tầm nhìn' },
  { value: 'ban-tho', label: 'Bàn thờ', hint: 'Một mặt chính diện trang trọng' },
  { value: 'ke-tivi', label: 'Kệ tủ / Kệ tivi', hint: 'Dựa tường, hướng mặt hoa ra trước' },
  { value: 'goc-phong', label: 'Góc phòng', hint: 'Dáng vươn cao, tạo điểm nhấn' },
  { value: 'quay-le-tan', label: 'Bàn làm việc', hint: 'Gọn miệng, không vướng tay' },
];
