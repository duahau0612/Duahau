import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildCloudflareFluxPrompt,
  buildStrictImagePrompt,
  getOccasionLabel,
  getPlacementLabel,
  isValidCloudflareAccountId,
  normalizeAnalysisPayload,
  normalizePlanAndGuidePayload,
  resolveCloudflareModel,
  resolveReferenceCapableCloudflareModels,
  selectActiveImageProvider,
} from './src/utils/arrangementLogic.ts';
import type {
  AnalysisResult,
  ArrangementPlan,
  FlowerInput,
  ImageProvider,
  OccasionStyle,
  PlacementLocation,
} from './src/types/arrangement.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEXT_VISION_MODEL = 'gemini-4-hydrogen';
const TEXT_VISION_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const IMAGE_EDIT_MODEL = 'gemini-3.1-flash-lite-image';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('Chưa cấu hình khóa GEMINI_API_KEY trên máy chủ.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 500;
    (err as Error & { statusCode?: number; code?: string }).code = 'API_KEY_MISSING';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ClassifiedError {
  status: number;
  code: 'BILLING_REQUIRED' | 'RATE_LIMIT' | 'API_KEY_INVALID' | 'NETWORK' | 'GENERATION_FAILED';
  message: string;
}

function classifyGeminiError(error: unknown, isImageGeneration = false): ClassifiedError {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: isImageGeneration ? 'BILLING_REQUIRED' : 'API_KEY_INVALID',
      message: isImageGeneration
        ? 'Mô hình tạo ảnh từ ảnh thật cần khóa API có bật thanh toán. Bạn có thể chọn khóa API trong mục Settings > Secrets của AI Studio rồi nhấn "Thử tạo lại ảnh".'
        : 'Khóa Gemini API chưa hợp lệ hoặc chưa đủ quyền. Vui lòng kiểm tra lại trong mục Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: isImageGeneration ? 'BILLING_REQUIRED' : 'RATE_LIMIT',
      message: isImageGeneration
        ? 'Mô hình tạo ảnh hiện vượt hạn mức gói miễn phí hoặc cần khóa API trả phí trong mục Settings > Secrets. Phần hướng dẫn chi tiết bên dưới vẫn sẵn sàng để bạn sử dụng.'
        : 'Hệ thống đang tạm quá tải lượt gọi AI. Vui lòng đợi vài giây rồi nhấn Thử lại (ảnh của bạn vẫn được giữ nguyên).',
    };
  }

  if (lower.includes('fetch') || lower.includes('network') || lower.includes('econn') || lower.includes('timeout')) {
    return {
      status: 503,
      code: 'NETWORK',
      message: 'Kết nối mạng đang không ổn định. Ảnh bạn tải lên vẫn được giữ nguyên, hãy nhấn Thử lại sau vài giây.',
    };
  }

  return {
    status: 500,
    code: 'GENERATION_FAILED',
    message: isImageGeneration
      ? 'Không thể tạo ảnh mô phỏng lúc này. Bạn có thể nhấn "Tạo lại" để thử lại, các ảnh gốc vẫn được giữ nguyên.'
      : 'Không thể xử lý yêu cầu lúc này. Vui lòng nhấn Thử lại sau giây lát.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('timeout') || msg.includes('econn');
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
    }
  }
  throw lastErr;
}

function isQuotaExhaustedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota');
}

async function generateWithTextFallback(
  ai: GoogleGenAI,
  contents: unknown,
  baseConfig: Record<string, unknown>
) {
  try {
    return await withRetry(() =>
      ai.models.generateContent({
        model: TEXT_VISION_MODEL,
        contents: contents as never,
        config: {
          ...baseConfig,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        } as never,
      })
    );
  } catch (primaryErr) {
    if (!isQuotaExhaustedError(primaryErr)) {
      throw primaryErr;
    }
    // Primary free-tier model hit daily quota (20 RPD); seamlessly fall back to gemini-3.1-flash-lite
    return await withRetry(() =>
      ai.models.generateContent({
        model: TEXT_VISION_FALLBACK_MODEL,
        contents: contents as never,
        config: baseConfig as never,
      })
    );
  }
}

interface EncodedImageInput {
  id: string;
  base64Data: string;
  mimeType: string;
  stemCount?: number | null;
  label?: string;
}

function cleanBase64(input: string): string {
  const commaIdx = input.indexOf(',');
  return commaIdx >= 0 ? input.slice(commaIdx + 1) : input;
}

function getCloudflareConfig(): {
  configured: boolean;
  accountId: string;
  apiToken: string;
  model: ReturnType<typeof resolveCloudflareModel>;
} {
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const model = resolveCloudflareModel(process.env.CLOUDFLARE_IMAGE_MODEL);
  const configured = isValidCloudflareAccountId(accountId) && apiToken.length > 0;
  return { configured, accountId, apiToken, model };
}

async function renderWithCloudflareWorkersAI(params: {
  vaseImages: EncodedImageInput[];
  flowerImages: EncodedImageInput[];
  analysis: AnalysisResult;
  plan: ArrangementPlan;
  occasion: OccasionStyle;
  placement: PlacementLocation;
  variationSeed: number;
}): Promise<{ imageUrl: string; modelUsed: string }> {
  const cf = getCloudflareConfig();
  if (!cf.configured) {
    const err = new Error(
      'Chưa cấu hình CLOUDFLARE_ACCOUNT_ID và CLOUDFLARE_API_TOKEN trong mục Settings > Secrets của AI Studio.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'CLOUDFLARE_NOT_CONFIGURED';
    throw err;
  }

  // Always prioritize multi-reference FLUX.2 models (input_image_0..3) so the exact user vase & flowers are preserved
  const candidateModels = resolveReferenceCapableCloudflareModels(cf.model);
  const vaseImg = params.vaseImages[0];
  const referencedFlowers = params.flowerImages.slice(0, 3);

  // Zero extra Gemini calls on render/regenerate: uses plan.englishVisualPrompt or deterministic FLUX.2 prompt
  const prompt = buildCloudflareFluxPrompt({
    vase: params.analysis.vase,
    flowers: params.analysis.flowers,
    plan: params.plan,
    occasion: params.occasion,
    placement: params.placement,
    referencedFlowerCount: referencedFlowers.length,
    supportsReferenceImages: true,
    variationSeed: params.variationSeed,
  });

  const vaseBytes = Buffer.from(cleanBase64(vaseImg.base64Data), 'base64');
  const flowerBuffers = referencedFlowers.map((flowerImg) => ({
    bytes: Buffer.from(cleanBase64(flowerImg.base64Data), 'base64'),
    mimeType: flowerImg.mimeType || 'image/jpeg',
  }));

  let lastError: (Error & { statusCode?: number; code?: string; isCloudflareError?: boolean }) | null = null;

  for (const model of candidateModels) {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/ai/run/${model}`;
    const form = new FormData();
    form.append('prompt', prompt);
    // 512x688 keeps crisp mobile 3:4 framing while reducing Cloudflare daily neuron usage by >50%
    form.append('width', '512');
    form.append('height', '688');
    if (model === '@cf/black-forest-labs/flux-2-dev') {
      form.append('steps', '16');
    }

    form.append(
      'input_image_0',
      new Blob([vaseBytes], { type: vaseImg.mimeType || 'image/jpeg' }),
      'vase.jpg'
    );

    flowerBuffers.forEach((fb, idx) => {
      form.append(
        `input_image_${idx + 1}`,
        new Blob([fb.bytes], { type: fb.mimeType }),
        `flower_${idx + 1}.jpg`
      );
    });

    let fetchRes: Response;
    try {
      fetchRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cf.apiToken}`,
        },
        body: form,
        signal: AbortSignal.timeout(35000),
      });
    } catch (netErr) {
      console.error(
        `Cloudflare Workers AI network/timeout: model=${model}, err=${netErr instanceof Error ? netErr.message : 'unknown'}`
      );
      const timeoutErr = new Error(
        `Cloudflare Workers AI phản hồi chậm (${model}). Bạn hãy nhấn "Tạo lại" để thử lại.`
      ) as Error & { statusCode?: number; code?: string; isCloudflareError?: boolean };
      timeoutErr.isCloudflareError = true;
      timeoutErr.statusCode = 504;
      timeoutErr.code = 'NETWORK';
      lastError = timeoutErr;
      continue;
    }

    if (!fetchRes.ok) {
      let cfMessage = '';
      try {
        const errJson = (await fetchRes.json()) as { errors?: Array<{ message?: string }> };
        cfMessage = errJson.errors?.[0]?.message ?? '';
      } catch {
        // Ignore non-JSON error body
      }

      // Only log unexpected errors to stderr; 429 daily free-tier neuron exhaustion is an expected upstream quota limit
      if (fetchRes.status !== 429) {
        console.error(
          `Cloudflare Workers AI error: status=${fetchRes.status}, model=${model}, detail=${cfMessage || 'none'}`
        );
      }

      const isDailyNeuronQuota =
        fetchRes.status === 429 && cfMessage.toLowerCase().includes('10,000 neurons');

      const err = new Error(
        fetchRes.status === 401 || fetchRes.status === 403
          ? 'Cloudflare Account ID hoặc API Token chưa đúng quyền Workers AI. Vui lòng kiểm tra lại trong Settings > Secrets.'
          : isDailyNeuronQuota
            ? 'Tài khoản Cloudflare miễn phí của bạn đã dùng hết 10.000 neuron trong ngày (hạn mức sẽ tự làm mới vào 07:00 sáng giờ Việt Nam). Bạn vẫn có thể xem đầy đủ hướng dẫn cắm từng bước bên dưới, hoặc dùng nút Gemini AI / nâng cấp gói Cloudflare Workers Paid.'
            : fetchRes.status === 429
              ? 'Cloudflare Workers AI đang tạm vượt hạn mức trong ngày (tự làm mới vào 07:00 sáng giờ Việt Nam). Bạn có thể thử lại sau hoặc chuyển sang Gemini AI.'
              : `Cloudflare Workers AI chưa tạo được ảnh (${model}${cfMessage ? `: ${cfMessage}` : ''}). Bạn hãy nhấn "Tạo lại" để thử lại.`
      ) as Error & { statusCode?: number; code?: string; isCloudflareError?: boolean };

      err.isCloudflareError = true;
      err.statusCode = fetchRes.status;
      err.code =
        fetchRes.status === 401 || fetchRes.status === 403
          ? 'CLOUDFLARE_AUTH_ERROR'
          : fetchRes.status === 429
            ? 'RATE_LIMIT'
            : 'GENERATION_FAILED';

      // Auth/rate-limit errors apply to the whole account — don't loop futilely
      if (fetchRes.status === 401 || fetchRes.status === 403 || fetchRes.status === 429) {
        throw err;
      }

      lastError = err;
      continue;
    }

    const contentType = (fetchRes.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.startsWith('image/')) {
      const arrayBuf = await fetchRes.arrayBuffer();
      const b64 = Buffer.from(arrayBuf).toString('base64');
      return { imageUrl: `data:${contentType.split(';')[0]};base64,${b64}`, modelUsed: model };
    }

    const json = (await fetchRes.json()) as {
      success?: boolean;
      result?: { image?: string };
      errors?: Array<{ message?: string }>;
    };

    const base64Image = json.result?.image;
    if (base64Image) {
      const imageUrl = base64Image.startsWith('data:')
        ? base64Image
        : `data:image/jpeg;base64,${base64Image}`;
      return { imageUrl, modelUsed: model };
    }

    const emptyErr = new Error(
      'Cloudflare Workers AI chưa trả về dữ liệu hình ảnh trong lượt này. Hãy nhấn "Tạo lại" để thử lại.'
    ) as Error & { statusCode?: number; code?: string; isCloudflareError?: boolean };
    emptyErr.isCloudflareError = true;
    emptyErr.statusCode = 502;
    emptyErr.code = 'GENERATION_FAILED';
    lastError = emptyErr;
  }

  throw (
    lastError ??
    Object.assign(
      new Error('Cloudflare Workers AI chưa tạo được ảnh từ ảnh gốc. Bạn hãy nhấn "Tạo lại" để thử lại.'),
      { statusCode: 502, code: 'GENERATION_FAILED', isCloudflareError: true }
    )
  );
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Read-only non-sensitive capability check for available image providers
  app.get('/api/image-provider', (_req, res) => {
    const cf = getCloudflareConfig();
    const effectiveRefModel = resolveReferenceCapableCloudflareModels(cf.model)[0];
    return res.json({
      cloudflareConfigured: cf.configured,
      cloudflareModel: effectiveRefModel,
      defaultProvider: cf.configured ? 'cloudflare' : 'gemini',
    });
  });

  // Step 2: Vision analysis of uploaded vase(s) and flower types
  app.post('/api/analyze', async (req, res) => {
    try {
      const { vaseImages, flowerImages } = req.body as {
        vaseImages?: EncodedImageInput[];
        flowerImages?: EncodedImageInput[];
      };

      if (!Array.isArray(vaseImages) || vaseImages.length === 0) {
        return res.status(400).json({ error: 'Vui lòng cung cấp ít nhất 1 ảnh bình.' });
      }
      if (!Array.isArray(flowerImages) || flowerImages.length === 0) {
        return res.status(400).json({ error: 'Vui lòng cung cấp ít nhất 1 loại hoa.' });
      }

      const ai = getAiClient();
      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
        {
          text: [
            'Bạn là nghệ nhân cắm hoa giả giàu kinh nghiệm tại Việt Nam.',
            'Hãy phân tích kỹ các ảnh BÌNH và từng loại HOA GIẢ mà người dùng cung cấp bằng tiếng Việt đơn giản, dễ hiểu cho người không rành công nghệ.',
            'Kiểm tra chất lượng từng ảnh: nếu ảnh quá mờ, quá tối, bị lóa nặng hoặc không nhận ra bình/hoa, hãy ghi rõ vào mảng qualityIssues với severity="error" (nếu không thể nhận dạng) hoặc "warning" (nếu chỉ hơi mờ nhưng vẫn xem được).',
            'Ước lượng thực tế kích thước bình (chiều cao cm, độ rộng miệng cm), màu sắc, chất liệu, hoa văn, và với từng loại hoa: tên gọi dễ hiểu tiếng Việt, màu sắc, cỡ bông, dạng cành, chiều dài cành ước lượng (cm), vai trò phù hợp (chinh / phu / la-dem / tao-dang), và số cành nhìn thấy trong ảnh nếu người dùng chưa nhập.',
            'Nếu tổng số hoa quá ít hoặc quá nhiều so với bình, ghi lời khuyên nhẹ nhàng vào balanceWarning.',
          ].join('\n'),
        },
      ];

      vaseImages.forEach((v, idx) => {
        parts.push({ text: `Ảnh BÌNH #${idx + 1} (id=${v.id}):` });
        parts.push({
          inlineData: {
            data: cleanBase64(v.base64Data),
            mimeType: v.mimeType || 'image/jpeg',
          },
        });
      });

      flowerImages.forEach((f, idx) => {
        const countText =
          typeof f.stemCount === 'number' && f.stemCount > 0
            ? `người dùng khai báo có ${f.stemCount} cành`
            : 'người dùng chưa nhập số cành, hãy ước lượng từ ảnh';
        parts.push({ text: `Ảnh HOA #${idx + 1} (id=${f.id}, ${countText}):` });
        parts.push({
          inlineData: {
            data: cleanBase64(f.base64Data),
            mimeType: f.mimeType || 'image/jpeg',
          },
        });
      });

      const response = await generateWithTextFallback(ai, { parts }, {
        responseMimeType: 'application/json',
        responseSchema: {
              type: Type.OBJECT,
              properties: {
                vase: {
                  type: Type.OBJECT,
                  properties: {
                    shape: { type: Type.STRING },
                    estimatedHeightCm: { type: Type.NUMBER },
                    mouthWidthCm: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                    material: { type: Type.STRING },
                    pattern: { type: Type.STRING },
                    stabilityNote: { type: Type.STRING },
                  },
                  required: ['shape', 'estimatedHeightCm', 'mouthWidthCm', 'color', 'material', 'pattern', 'stabilityNote'],
                },
                flowers: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      name: { type: Type.STRING },
                      color: { type: Type.STRING },
                      bloomSize: { type: Type.STRING },
                      flowerForm: { type: Type.STRING },
                      estimatedStemLengthCm: { type: Type.NUMBER },
                      role: { type: Type.STRING },
                      detectedStemCount: { type: Type.INTEGER },
                    },
                    required: ['id', 'name', 'color', 'bloomSize', 'flowerForm', 'estimatedStemLengthCm', 'role', 'detectedStemCount'],
                  },
                },
                qualityIssues: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      targetType: { type: Type.STRING },
                      targetId: { type: Type.STRING },
                      targetLabel: { type: Type.STRING },
                      severity: { type: Type.STRING },
                      issue: { type: Type.STRING },
                      suggestion: { type: Type.STRING },
                    },
                    required: ['targetType', 'targetId', 'targetLabel', 'severity', 'issue', 'suggestion'],
                  },
                },
                balanceWarning: { type: Type.STRING },
                summaryNote: { type: Type.STRING },
              },
              required: ['vase', 'flowers', 'qualityIssues', 'summaryNote'],
            },
          });

      const text = (response.text ?? '{}').trim();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const mappedInputs: FlowerInput[] = flowerImages.map((f) => ({
        id: f.id,
        photo: { id: f.id, previewUrl: '', mimeType: f.mimeType, fileName: '' },
        stemCount: typeof f.stemCount === 'number' ? f.stemCount : null,
        label: f.label,
      }));
      const analysis = normalizeAnalysisPayload(parsed, mappedInputs);
      return res.json({ analysis });
    } catch (error) {
      const classified = classifyGeminiError(error, false);
      return res.status(classified.status).json({ error: classified.message, code: classified.code });
    }
  });

  // Step 3 & Step 5: Structured arrangement plan + matching step-by-step Vietnamese guide
  app.post('/api/plan-and-guide', async (req, res) => {
    try {
      const { analysis, occasion, placement } = req.body as {
        analysis?: AnalysisResult;
        occasion?: OccasionStyle;
        placement?: PlacementLocation;
      };

      if (!analysis || !analysis.vase || !Array.isArray(analysis.flowers) || analysis.flowers.length === 0) {
        return res.status(400).json({ error: 'Thiếu dữ liệu phân tích bình và hoa để lập kế hoạch.' });
      }

      const ai = getAiClient();
      const safeOccasion: OccasionStyle = occasion ?? 'phong-khach';
      const safePlacement: PlacementLocation = placement ?? 'ban-tra';

      const prompt = [
        'Bạn là nghệ nhân cắm hoa giả dạy cho người mới bắt đầu trên điện thoại. Viết tiếng Việt ngắn gọn, thân thiện, dễ làm theo.',
        '',
        'THÔNG TIN BÌNH VÀ HOA NGƯỜI DÙNG ĐÃ XÁC NHẬN:',
        `Bình: ${analysis.vase.shape}, cao ~${analysis.vase.estimatedHeightCm} cm, miệng rộng ~${analysis.vase.mouthWidthCm} cm, màu ${analysis.vase.color}, chất liệu ${analysis.vase.material}, hoa văn ${analysis.vase.pattern}.`,
        'Các loại hoa hiện có:',
        ...analysis.flowers.map(
          (f, i) =>
            `${i + 1}. [id=${f.id}] ${f.name} — Số cành có: ${f.stemCount} cành — Màu: ${f.color} — Cỡ bông: ${f.bloomSize} — Dạng: ${f.flowerForm} — Dài cành ước lượng: ${f.estimatedStemLengthCm} cm — Vai trò: ${f.role}`
        ),
        `Dịp / Phong cách mong muốn: ${getOccasionLabel(safeOccasion)}.`,
        `Vị trí đặt bình: ${getPlacementLabel(safePlacement)}.`,
        '',
        'YÊU CẦU LẬP KẾ HOẠCH (plan) VÀ HƯỚNG DẪN (guide) KHỚP NHAU 100%:',
        '1. CHỈ SỬ DỤNG các loại hoa người dùng có, KHÔNG tự thêm loại hoa hay phụ kiện trang trí mới (chỉ được thêm dụng cụ cơ bản như xốp khô, kìm cắt dây kẽm, băng keo, đá/sỏi dằn đáy).',
        '2. Nếu số cành người dùng có hơi ít hoặc quá nhiều so với bình/phong cách, hãy tự điều chỉnh kiểu cắm phù hợp (ví dụ dáng tối giản hoặc để dư vài cành) và giải thích rõ trong plan.adjustmentNote.',
        '3. Số cành stemsUsed trong plan.placements không bao giờ vượt quá số cành người dùng có, và PHẢI khớp chính xác với các bước trong guide.steps và guide.prepList.',
        '4. Trong guide.steps: chia thành 4–6 bước đánh số theo đúng trình tự cắm (cố định xốp/đáy -> khung lá hoặc cành tạo dáng -> hoa chính -> hoa phụ -> hoàn thiện).',
        '   Mỗi bước PHẢI có đủ: title, action (cụ thể dùng mấy cành loại nào), cutLength (ghi rõ theo tỷ lệ chiều cao bình, ví dụ "Gấp 1,5 lần chiều cao bình, khoảng 39 cm"), placement (vị trí cụ thể), tiltAngle (góc nghiêng độ), và tip (1 câu ngắn bắt đầu bằng "Mẹo: ...").',
        '5. Phần guide.commonMistakes: nêu 3 lỗi thường gặp thực tế (hoa nghiêng, bình nặng đầu, bó cứng/lộ xốp...) và cách sửa nhanh.',
        '6. Phần guide.naturalShapingTips: nêu 3 mẹo ngắn cách uốn kẽm, tách cánh hoa và chỉnh lá cho giống hoa thật.',
        '7. Trong plan.englishVisualPrompt: viết 1 đoạn tiếng Anh ngắn gọn (90–140 từ) mô tả chính xác ảnh mô phỏng để gửi sang mô hình ảnh FLUX.2: bắt buộc nhắc giữ nguyên chiếc bình từ "image 0" (ghi rõ màu sắc, chất liệu, hoa văn bằng tiếng Anh, không đổi sang bình thủy tinh nếu là bình gốm), cắm TẤT CẢ cành hoa và lá từ "image 1", "image 2"... vào TRONG miệng bình (không rải lá lên bàn), ghi đúng màu và số cành từng loại, không thêm hoa màu khác, góc chụp chính diện toàn thân thấy trọn từ đáy bình tới ngọn hoa trên bàn gỗ sáng nền tường trắng kem.',
      ].join('\n');

      const response = await generateWithTextFallback(ai, prompt, {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            plan: {
              type: Type.OBJECT,
              properties: {
                styleName: { type: Type.STRING },
                shapeCategory: { type: Type.STRING },
                totalHeightRatio: { type: Type.NUMBER },
                adjustmentNote: { type: Type.STRING },
                compositionSummary: { type: Type.STRING },
                englishVisualPrompt: { type: Type.STRING },
                placements: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      flowerId: { type: Type.STRING },
                      flowerName: { type: Type.STRING },
                      stemsUsed: { type: Type.INTEGER },
                      role: { type: Type.STRING },
                      heightRatio: { type: Type.NUMBER },
                      positionDescription: { type: Type.STRING },
                      angleDescription: { type: Type.STRING },
                    },
                    required: [
                      'flowerId',
                      'flowerName',
                      'stemsUsed',
                      'role',
                      'heightRatio',
                      'positionDescription',
                      'angleDescription',
                    ],
                  },
                },
              },
              required: [
                'styleName',
                'shapeCategory',
                'totalHeightRatio',
                'compositionSummary',
                'englishVisualPrompt',
                'placements',
              ],
            },
                guide: {
                  type: Type.OBJECT,
                  properties: {
                    summaryTitle: { type: Type.STRING },
                    prepList: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          detail: { type: Type.STRING },
                          category: { type: Type.STRING },
                        },
                        required: ['name', 'detail', 'category'],
                      },
                    },
                    steps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          action: { type: Type.STRING },
                          cutLength: { type: Type.STRING },
                          placement: { type: Type.STRING },
                          tiltAngle: { type: Type.STRING },
                          tip: { type: Type.STRING },
                        },
                        required: ['title', 'action', 'cutLength', 'placement', 'tiltAngle', 'tip'],
                      },
                    },
                    commonMistakes: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          problem: { type: Type.STRING },
                          quickFix: { type: Type.STRING },
                        },
                        required: ['problem', 'quickFix'],
                      },
                    },
                    naturalShapingTips: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['summaryTitle', 'prepList', 'steps', 'commonMistakes', 'naturalShapingTips'],
                },
              },
              required: ['plan', 'guide'],
            },
          });

      const text = (response.text ?? '{}').trim();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const { plan, guide } = normalizePlanAndGuidePayload(parsed, analysis);
      return res.json({ plan, guide });
    } catch (error) {
      const classified = classifyGeminiError(error, false);
      return res.status(classified.status).json({ error: classified.message, code: classified.code });
    }
  });

  // Step 4: Reference-based AI image generation using Cloudflare Workers AI (FLUX.2) or Gemini
  app.post('/api/render-image', async (req, res) => {
    try {
      const { vaseImages, flowerImages, analysis, plan, occasion, placement, variationSeed, provider } = req.body as {
        vaseImages?: EncodedImageInput[];
        flowerImages?: EncodedImageInput[];
        analysis?: AnalysisResult;
        plan?: ArrangementPlan;
        occasion?: OccasionStyle;
        placement?: PlacementLocation;
        variationSeed?: number;
        provider?: ImageProvider;
      };

      if (!Array.isArray(vaseImages) || vaseImages.length === 0 || !Array.isArray(flowerImages) || flowerImages.length === 0) {
        return res.status(400).json({ error: 'Thiếu ảnh tham chiếu của bình hoặc hoa để tạo ảnh mô phỏng.' });
      }
      if (!analysis || !plan) {
        return res.status(400).json({ error: 'Thiếu kế hoạch cắm hoa để tạo ảnh.' });
      }

      const cf = getCloudflareConfig();
      const activeProvider = selectActiveImageProvider(provider, cf.configured);
      const safeOccasion: OccasionStyle = occasion ?? 'phong-khach';
      const safePlacement: PlacementLocation = placement ?? 'ban-tra';
      const safeSeed = typeof variationSeed === 'number' ? variationSeed : 0;

      if (activeProvider === 'cloudflare') {
        const rendered = await renderWithCloudflareWorkersAI({
          vaseImages,
          flowerImages,
          analysis,
          plan,
          occasion: safeOccasion,
          placement: safePlacement,
          variationSeed: safeSeed,
        });
        return res.json({
          imageUrl: rendered.imageUrl,
          providerUsed: 'cloudflare',
          modelUsed: rendered.modelUsed,
        });
      }

      const ai = getAiClient();
      const strictPrompt = buildStrictImagePrompt({
        vase: analysis.vase,
        flowers: analysis.flowers,
        plan,
        occasion: safeOccasion,
        placement: safePlacement,
        variationSeed: safeSeed,
      });

      const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

      // Attach every original vase image as explicit visual reference
      vaseImages.forEach((v, idx) => {
        parts.push({
          text: `Ảnh tham chiếu BÌNH GỐC #${idx + 1} (bắt buộc giữ nguyên hình dạng, màu sắc, hoa văn và chất liệu chiếc bình này):`,
        });
        parts.push({
          inlineData: {
            data: cleanBase64(v.base64Data),
            mimeType: v.mimeType || 'image/jpeg',
          },
        });
      });

      // Attach every original flower photo as explicit visual reference
      flowerImages.forEach((f, idx) => {
        const flowerInfo = analysis.flowers.find((af) => af.id === f.id) ?? analysis.flowers[idx];
        const placementInfo = plan.placements.find((pl) => pl.flowerId === f.id) ?? plan.placements[idx];
        parts.push({
          text: `Ảnh tham chiếu HOA GỐC #${idx + 1} (${flowerInfo?.name ?? `Loại hoa ${idx + 1}`}, dùng đúng ${placementInfo?.stemsUsed ?? flowerInfo?.stemCount ?? 3} cành, giữ nguyên màu sắc, kiểu cánh, lá và kích thước bông):`,
        });
        parts.push({
          inlineData: {
            data: cleanBase64(f.base64Data),
            mimeType: f.mimeType || 'image/jpeg',
          },
        });
      });

      parts.push({ text: strictPrompt });

      const response = await ai.models.generateContent({
        model: IMAGE_EDIT_MODEL,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: '3:4',
          },
        },
      });

      let imageUrl: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) {
        return res.status(502).json({
          error: 'Mô hình chưa trả về hình ảnh trong lượt này. Bạn hãy nhấn "Tạo lại" để thử lại nhé.',
          code: 'GENERATION_FAILED',
        });
      }

      return res.json({ imageUrl, providerUsed: 'gemini' });
    } catch (error) {
      const customErr = error as Error & {
        statusCode?: number;
        code?: string;
        isCloudflareError?: boolean;
      };
      if (
        customErr.isCloudflareError ||
        customErr.code === 'CLOUDFLARE_NOT_CONFIGURED' ||
        customErr.code === 'CLOUDFLARE_AUTH_ERROR'
      ) {
        return res.status(customErr.statusCode || 400).json({
          error: customErr.message,
          code: customErr.code || 'GENERATION_FAILED',
        });
      }
      const classified = classifyGeminiError(error, true);
      return res.status(classified.status).json({ error: classified.message, code: classified.code });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
