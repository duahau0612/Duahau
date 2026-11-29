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

interface CloudflareAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface CloudflareAiBinding {
  run(
    model: string,
    inputs: Record<string, unknown>
  ): Promise<
    | { image?: string; result?: { image?: string } }
    | ReadableStream<Uint8Array>
    | Uint8Array
    | ArrayBuffer
  >;
}

export interface WorkerEnv {
  ASSETS: CloudflareAssetsBinding;
  AI?: CloudflareAiBinding;
  GEMINI_API_KEY?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  CLOUDFLARE_IMAGE_MODEL?: string;
}

interface EncodedImageInput {
  id: string;
  base64Data: string;
  mimeType: string;
  stemCount?: number | null;
  label?: string;
}

type GeminiRestPart =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } };

// Public Gemini API models first (guaranteed available on external Cloudflare Workers keys),
// followed by AI Studio aliases as additional fallbacks.
const TEXT_VISION_MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

const IMAGE_EDIT_MODEL_CHAIN = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-lite-image',
] as const;

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_BODY_BYTES = 25 * 1024 * 1024;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function cleanBase64(input: string): string {
  const commaIdx = input.indexOf(',');
  return commaIdx >= 0 ? input.slice(commaIdx + 1) : input;
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const cleaned = cleanBase64(base64).replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function getGeminiApiKey(env: WorkerEnv): string {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'Chưa cấu hình biến bí mật GEMINI_API_KEY trong Cloudflare Workers (Settings > Variables and Secrets).'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 500;
    err.code = 'API_KEY_MISSING';
    throw err;
  }
  return apiKey;
}

interface GeminiHttpError extends Error {
  httpStatus?: number;
  apiStatus?: string;
  code?: string;
}

function createGeminiHttpError(
  httpStatus: number,
  apiStatus: string,
  detail: string
): GeminiHttpError {
  const err = new Error(detail || `Gemini HTTP ${httpStatus}`) as GeminiHttpError;
  err.httpStatus = httpStatus;
  err.apiStatus = apiStatus;
  return err;
}

function shouldFallbackToNextGeminiModel(err: unknown): boolean {
  const e = err as GeminiHttpError | undefined;
  const status = e?.httpStatus ?? 0;
  const msg = (e?.message ?? '').toLowerCase();
  if (status === 404 || status === 429 || status === 503) return true;
  if (status === 400 && (msg.includes('model') || msg.includes('thinking') || msg.includes('not found'))) {
    return true;
  }
  return (
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota')
  );
}

async function callGeminiRest(params: {
  apiKey: string;
  model: string;
  parts: GeminiRestPart[];
  generationConfig?: Record<string, unknown>;
}): Promise<{
  text: string;
  inlineImages: Array<{ data: string; mimeType: string }>;
}> {
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(params.model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: params.parts }],
      generationConfig: params.generationConfig,
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!res.ok) {
    let apiStatus = '';
    let apiMessage = '';
    try {
      const errBody = (await res.json()) as {
        error?: { status?: string; message?: string };
      };
      apiStatus = errBody.error?.status ?? '';
      apiMessage = errBody.error?.message ?? '';
    } catch {
      // Ignore non-JSON body
    }
    throw createGeminiHttpError(res.status, apiStatus, apiMessage || `HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          inlineData?: { data?: string; mimeType?: string };
        }>;
      };
    }>;
  };

  const outParts = data.candidates?.[0]?.content?.parts ?? [];
  const textChunks: string[] = [];
  const inlineImages: Array<{ data: string; mimeType: string }> = [];

  for (const part of outParts) {
    if (typeof part.text === 'string') {
      textChunks.push(part.text);
    }
    if (part.inlineData?.data) {
      inlineImages.push({
        data: part.inlineData.data,
        mimeType: part.inlineData.mimeType || 'image/png',
      });
    }
  }

  return { text: textChunks.join('').trim(), inlineImages };
}

async function callGeminiWithFallback(params: {
  apiKey: string;
  models: readonly string[];
  parts: GeminiRestPart[];
  generationConfig?: Record<string, unknown>;
}) {
  let lastErr: unknown;
  for (const model of params.models) {
    try {
      return await callGeminiRest({
        apiKey: params.apiKey,
        model,
        parts: params.parts,
        generationConfig: params.generationConfig,
      });
    } catch (err) {
      lastErr = err;
      if (!shouldFallbackToNextGeminiModel(err)) {
        throw err;
      }
    }
  }
  throw lastErr;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  return trimmed;
}

interface ClassifiedError {
  status: number;
  code:
    | 'API_KEY_MISSING'
    | 'BILLING_REQUIRED'
    | 'RATE_LIMIT'
    | 'API_KEY_INVALID'
    | 'REGION_UNSUPPORTED'
    | 'NETWORK'
    | 'GENERATION_FAILED';
  message: string;
}

function classifyGeminiError(error: unknown, isImageGeneration = false): ClassifiedError {
  const custom = error as GeminiHttpError | undefined;
  if (custom?.code === 'API_KEY_MISSING') {
    return {
      status: 500,
      code: 'API_KEY_MISSING',
      message: custom.message,
    };
  }

  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const lower = rawMessage.toLowerCase();
  const httpStatus = custom?.httpStatus ?? 0;

  if (lower.includes('user location is not supported') || custom?.apiStatus === 'FAILED_PRECONDITION') {
    return {
      status: 400,
      code: 'REGION_UNSUPPORTED',
      message:
        'Máy chủ đang kết nối từ khu vực chưa được Google Gemini hỗ trợ. Nếu điện thoại đang bật VPN, hãy thử tắt VPN rồi nhấn "Phân tích lại" nhé.',
    };
  }

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return {
      status: 403,
      code: isImageGeneration ? 'BILLING_REQUIRED' : 'API_KEY_INVALID',
      message: isImageGeneration
        ? 'Mô hình tạo ảnh Gemini cần khóa API có bật thanh toán trong mục Settings > Variables and Secrets của Cloudflare Workers.'
        : 'Khóa GEMINI_API_KEY trong Cloudflare Workers chưa hợp lệ hoặc chưa đủ quyền. Vui lòng kiểm tra lại tại Settings > Variables and Secrets.',
    };
  }

  if (httpStatus === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: isImageGeneration ? 'BILLING_REQUIRED' : 'RATE_LIMIT',
      message: isImageGeneration
        ? 'Mô hình tạo ảnh Gemini hiện vượt hạn mức gói miễn phí. Bạn có thể dùng nút Cloudflare AI hoặc xem hướng dẫn từng bước bên dưới.'
        : 'Khóa Gemini API hiện tạm chạm giới hạn lượt gọi miễn phí. Vui lòng đợi 1 phút rồi nhấn "Phân tích lại" (ảnh của bạn vẫn được giữ nguyên).',
    };
  }

  if (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('econn') ||
    lower.includes('timeout') ||
    lower.includes('abort')
  ) {
    return {
      status: 503,
      code: 'NETWORK',
      message:
        'Kết nối mạng tới máy chủ AI bị chậm hoặc gián đoạn. Ảnh bạn tải lên vẫn được giữ nguyên, hãy nhấn Thử lại sau vài giây.',
    };
  }

  const safeTag = httpStatus ? ` (mã ${httpStatus})` : '';
  return {
    status: 500,
    code: 'GENERATION_FAILED',
    message: isImageGeneration
      ? `Không thể tạo ảnh mô phỏng lúc này${safeTag}. Bạn có thể nhấn "Tạo lại" để thử lại, các ảnh gốc vẫn được giữ nguyên.`
      : `Không thể xử lý yêu cầu lúc này${safeTag}. Vui lòng kiểm tra lại GEMINI_API_KEY trong Cloudflare Workers Secrets rồi nhấn Thử lại.`,
  };
}

function getCloudflareConfig(env: WorkerEnv) {
  const hasAiBinding = Boolean(env.AI && typeof env.AI.run === 'function');
  const accountId = (env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const apiToken = (env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const hasRestCreds = isValidCloudflareAccountId(accountId) && apiToken.length > 0;
  const rawModel = resolveCloudflareModel(env.CLOUDFLARE_IMAGE_MODEL);
  const candidateModels = resolveReferenceCapableCloudflareModels(rawModel);
  return {
    configured: hasAiBinding || hasRestCreds,
    hasAiBinding,
    accountId,
    apiToken,
    effectiveModel: candidateModels[0],
    candidateModels,
  };
}

function createCloudflareError(
  status: number,
  model: string,
  detail: string
): Error & { statusCode: number; code: string; isCloudflareError: boolean } {
  const isDailyNeuronQuota =
    status === 429 ||
    detail.toLowerCase().includes('10,000 neurons') ||
    detail.toLowerCase().includes('quota');

  const message =
    status === 401 || status === 403
      ? 'Cloudflare Account ID hoặc API Token chưa đúng quyền Workers AI. Vui lòng kiểm tra lại trong Cloudflare Workers Secrets.'
      : isDailyNeuronQuota
        ? 'Tài khoản Cloudflare miễn phí của bạn đã dùng hết 10.000 neuron trong ngày (hạn mức sẽ tự làm mới vào 07:00 sáng giờ Việt Nam). Bạn vẫn có thể xem đầy đủ hướng dẫn cắm từng bước bên dưới, hoặc chuyển sang Gemini AI / nâng cấp Cloudflare Workers Paid.'
        : `Cloudflare Workers AI chưa tạo được ảnh (${model}${detail ? `: ${detail}` : ''}). Bạn hãy nhấn "Tạo lại" để thử lại.`;

  const err = new Error(message) as Error & {
    statusCode: number;
    code: string;
    isCloudflareError: boolean;
  };
  err.isCloudflareError = true;
  err.statusCode = isDailyNeuronQuota ? 429 : status;
  err.code =
    status === 401 || status === 403
      ? 'CLOUDFLARE_AUTH_ERROR'
      : isDailyNeuronQuota
        ? 'RATE_LIMIT'
        : 'GENERATION_FAILED';
  return err;
}

async function normalizeBindingAiOutput(output: unknown): Promise<string | null> {
  if (!output) return null;

  if (output instanceof Uint8Array) {
    return `data:image/jpeg;base64,${uint8ArrayToBase64(output)}`;
  }

  if (output instanceof ArrayBuffer) {
    return `data:image/jpeg;base64,${uint8ArrayToBase64(new Uint8Array(output))}`;
  }

  if (typeof ReadableStream !== 'undefined' && output instanceof ReadableStream) {
    const ab = await new Response(output).arrayBuffer();
    return `data:image/jpeg;base64,${uint8ArrayToBase64(new Uint8Array(ab))}`;
  }

  if (typeof output === 'object') {
    const obj = output as { image?: string; result?: { image?: string } };
    const b64 = obj.image ?? obj.result?.image;
    if (typeof b64 === 'string' && b64.length > 0) {
      return b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
    }
  }

  return null;
}

async function renderWithCloudflareWorkersAI(
  env: WorkerEnv,
  params: {
    vaseImages: EncodedImageInput[];
    flowerImages: EncodedImageInput[];
    analysis: AnalysisResult;
    plan: ArrangementPlan;
    occasion: OccasionStyle;
    placement: PlacementLocation;
    variationSeed: number;
  }
): Promise<{ imageUrl: string; modelUsed: string }> {
  const cf = getCloudflareConfig(env);
  if (!cf.configured) {
    const err = new Error(
      'Chưa cấu hình Cloudflare Workers AI binding hoặc CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN.'
    ) as Error & { statusCode: number; code: string; isCloudflareError: boolean };
    err.statusCode = 400;
    err.code = 'CLOUDFLARE_NOT_CONFIGURED';
    err.isCloudflareError = true;
    throw err;
  }

  const vaseImg = params.vaseImages[0];
  const referencedFlowers = params.flowerImages.slice(0, 3);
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

  const vaseBytes = base64ToUint8Array(vaseImg.base64Data);
  const flowerBuffers = referencedFlowers.map((flowerImg) => ({
    bytes: base64ToUint8Array(flowerImg.base64Data),
    mimeType: flowerImg.mimeType || 'image/jpeg',
  }));

  let lastError: (Error & { statusCode?: number; code?: string; isCloudflareError?: boolean }) | null = null;

  for (const model of cf.candidateModels) {
    const form = new FormData();
    form.append('prompt', prompt);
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

    if (cf.hasAiBinding && env.AI) {
      try {
        const formResponse = new Response(form);
        const contentType = formResponse.headers.get('content-type') ?? 'multipart/form-data';
        const output = await env.AI.run(model, {
          multipart: {
            body: formResponse.body,
            contentType,
          },
        });
        const imageUrl = await normalizeBindingAiOutput(output);
        if (imageUrl) {
          return { imageUrl, modelUsed: model };
        }
        lastError = createCloudflareError(502, model, '');
        continue;
      } catch (aiErr) {
        const detail = aiErr instanceof Error ? aiErr.message : String(aiErr ?? '');
        const status =
          detail.toLowerCase().includes('10,000 neurons') || detail.includes('429') ? 429 : 500;
        const wrapped = createCloudflareError(status, model, detail);
        if (wrapped.statusCode === 429 || wrapped.statusCode === 401 || wrapped.statusCode === 403) {
          throw wrapped;
        }
        lastError = wrapped;
        continue;
      }
    }

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/ai/run/${model}`;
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
    } catch {
      lastError = createCloudflareError(504, model, 'timeout');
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
      const wrapped = createCloudflareError(fetchRes.status, model, cfMessage);
      if (fetchRes.status === 401 || fetchRes.status === 403 || fetchRes.status === 429) {
        throw wrapped;
      }
      lastError = wrapped;
      continue;
    }

    const contentType = (fetchRes.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.startsWith('image/')) {
      const arrayBuf = await fetchRes.arrayBuffer();
      const b64 = uint8ArrayToBase64(new Uint8Array(arrayBuf));
      return { imageUrl: `data:${contentType.split(';')[0]};base64,${b64}`, modelUsed: model };
    }

    const json = (await fetchRes.json()) as { result?: { image?: string } };
    const b64 = json.result?.image;
    if (b64) {
      const imageUrl = b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
      return { imageUrl, modelUsed: model };
    }
    lastError = createCloudflareError(502, model, '');
  }

  throw lastError ?? createCloudflareError(502, cf.effectiveModel, '');
}

async function readJsonBody<T>(request: Request): Promise<T | null> {
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return null;
  }
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function handleAnalyze(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = await readJsonBody<{
      vaseImages?: EncodedImageInput[];
      flowerImages?: EncodedImageInput[];
    }>(request);

    if (!body) {
      return jsonResponse(
        { error: 'Dữ liệu gửi lên không hợp lệ hoặc vượt quá giới hạn dung lượng.' },
        400
      );
    }

    const { vaseImages, flowerImages } = body;
    if (!Array.isArray(vaseImages) || vaseImages.length === 0) {
      return jsonResponse({ error: 'Vui lòng cung cấp ít nhất 1 ảnh bình.' }, 400);
    }
    if (!Array.isArray(flowerImages) || flowerImages.length === 0) {
      return jsonResponse({ error: 'Vui lòng cung cấp ít nhất 1 loại hoa.' }, 400);
    }

    const apiKey = getGeminiApiKey(env);
    const parts: GeminiRestPart[] = [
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

    const response = await callGeminiWithFallback({
      apiKey,
      models: TEXT_VISION_MODEL_CHAIN,
      parts,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            vase: {
              type: 'OBJECT',
              properties: {
                shape: { type: 'STRING' },
                estimatedHeightCm: { type: 'NUMBER' },
                mouthWidthCm: { type: 'NUMBER' },
                color: { type: 'STRING' },
                material: { type: 'STRING' },
                pattern: { type: 'STRING' },
                stabilityNote: { type: 'STRING' },
              },
              required: [
                'shape',
                'estimatedHeightCm',
                'mouthWidthCm',
                'color',
                'material',
                'pattern',
                'stabilityNote',
              ],
            },
            flowers: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  id: { type: 'STRING' },
                  name: { type: 'STRING' },
                  color: { type: 'STRING' },
                  bloomSize: { type: 'STRING' },
                  flowerForm: { type: 'STRING' },
                  estimatedStemLengthCm: { type: 'NUMBER' },
                  role: { type: 'STRING' },
                  detectedStemCount: { type: 'INTEGER' },
                },
                required: [
                  'id',
                  'name',
                  'color',
                  'bloomSize',
                  'flowerForm',
                  'estimatedStemLengthCm',
                  'role',
                  'detectedStemCount',
                ],
              },
            },
            qualityIssues: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  targetType: { type: 'STRING' },
                  targetId: { type: 'STRING' },
                  targetLabel: { type: 'STRING' },
                  severity: { type: 'STRING' },
                  issue: { type: 'STRING' },
                  suggestion: { type: 'STRING' },
                },
                required: ['targetType', 'targetId', 'targetLabel', 'severity', 'issue', 'suggestion'],
              },
            },
            balanceWarning: { type: 'STRING' },
            summaryNote: { type: 'STRING' },
          },
          required: ['vase', 'flowers', 'qualityIssues', 'summaryNote'],
        },
      },
    });

    const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}')) as Record<string, unknown>;
    const mappedInputs: FlowerInput[] = flowerImages.map((f) => ({
      id: f.id,
      photo: { id: f.id, previewUrl: '', mimeType: f.mimeType, fileName: '' },
      stemCount: typeof f.stemCount === 'number' ? f.stemCount : null,
      label: f.label,
    }));
    const analysis = normalizeAnalysisPayload(parsed, mappedInputs);
    return jsonResponse({ analysis });
  } catch (error) {
    const classified = classifyGeminiError(error, false);
    return jsonResponse({ error: classified.message, code: classified.code }, classified.status);
  }
}

async function handlePlanAndGuide(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = await readJsonBody<{
      analysis?: AnalysisResult;
      occasion?: OccasionStyle;
      placement?: PlacementLocation;
    }>(request);

    if (
      !body ||
      !body.analysis ||
      !body.analysis.vase ||
      !Array.isArray(body.analysis.flowers) ||
      body.analysis.flowers.length === 0
    ) {
      return jsonResponse({ error: 'Thiếu dữ liệu phân tích bình và hoa để lập kế hoạch.' }, 400);
    }

    const apiKey = getGeminiApiKey(env);
    const { analysis } = body;
    const safeOccasion: OccasionStyle = body.occasion ?? 'phong-khach';
    const safePlacement: PlacementLocation = body.placement ?? 'ban-tra';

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

    const response = await callGeminiWithFallback({
      apiKey,
      models: TEXT_VISION_MODEL_CHAIN,
      parts: [{ text: prompt }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            plan: {
              type: 'OBJECT',
              properties: {
                styleName: { type: 'STRING' },
                shapeCategory: { type: 'STRING' },
                totalHeightRatio: { type: 'NUMBER' },
                adjustmentNote: { type: 'STRING' },
                compositionSummary: { type: 'STRING' },
                englishVisualPrompt: { type: 'STRING' },
                placements: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      flowerId: { type: 'STRING' },
                      flowerName: { type: 'STRING' },
                      stemsUsed: { type: 'INTEGER' },
                      role: { type: 'STRING' },
                      heightRatio: { type: 'NUMBER' },
                      positionDescription: { type: 'STRING' },
                      angleDescription: { type: 'STRING' },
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
              type: 'OBJECT',
              properties: {
                summaryTitle: { type: 'STRING' },
                prepList: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      name: { type: 'STRING' },
                      detail: { type: 'STRING' },
                      category: { type: 'STRING' },
                    },
                    required: ['name', 'detail', 'category'],
                  },
                },
                steps: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      title: { type: 'STRING' },
                      action: { type: 'STRING' },
                      cutLength: { type: 'STRING' },
                      placement: { type: 'STRING' },
                      tiltAngle: { type: 'STRING' },
                      tip: { type: 'STRING' },
                    },
                    required: ['title', 'action', 'cutLength', 'placement', 'tiltAngle', 'tip'],
                  },
                },
                commonMistakes: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      problem: { type: 'STRING' },
                      quickFix: { type: 'STRING' },
                    },
                    required: ['problem', 'quickFix'],
                  },
                },
                naturalShapingTips: {
                  type: 'ARRAY',
                  items: { type: 'STRING' },
                },
              },
              required: [
                'summaryTitle',
                'prepList',
                'steps',
                'commonMistakes',
                'naturalShapingTips',
              ],
            },
          },
          required: ['plan', 'guide'],
        },
      },
    });

    const parsed = JSON.parse(stripJsonCodeFences(response.text || '{}')) as Record<string, unknown>;
    const { plan, guide } = normalizePlanAndGuidePayload(parsed, analysis);
    return jsonResponse({ plan, guide });
  } catch (error) {
    const classified = classifyGeminiError(error, false);
    return jsonResponse({ error: classified.message, code: classified.code }, classified.status);
  }
}

async function handleRenderImage(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = await readJsonBody<{
      vaseImages?: EncodedImageInput[];
      flowerImages?: EncodedImageInput[];
      analysis?: AnalysisResult;
      plan?: ArrangementPlan;
      occasion?: OccasionStyle;
      placement?: PlacementLocation;
      variationSeed?: number;
      provider?: ImageProvider;
    }>(request);

    if (!body) {
      return jsonResponse(
        { error: 'Dữ liệu gửi lên không hợp lệ hoặc vượt quá giới hạn dung lượng.' },
        400
      );
    }

    const { vaseImages, flowerImages, analysis, plan, occasion, placement, variationSeed, provider } = body;
    if (
      !Array.isArray(vaseImages) ||
      vaseImages.length === 0 ||
      !Array.isArray(flowerImages) ||
      flowerImages.length === 0
    ) {
      return jsonResponse(
        { error: 'Thiếu ảnh tham chiếu của bình hoặc hoa để tạo ảnh mô phỏng.' },
        400
      );
    }
    if (!analysis || !plan) {
      return jsonResponse({ error: 'Thiếu kế hoạch cắm hoa để tạo ảnh.' }, 400);
    }

    const cf = getCloudflareConfig(env);
    const activeProvider = selectActiveImageProvider(provider, cf.configured);
    const safeOccasion: OccasionStyle = occasion ?? 'phong-khach';
    const safePlacement: PlacementLocation = placement ?? 'ban-tra';
    const safeSeed = typeof variationSeed === 'number' ? variationSeed : 0;

    if (activeProvider === 'cloudflare') {
      const rendered = await renderWithCloudflareWorkersAI(env, {
        vaseImages,
        flowerImages,
        analysis,
        plan,
        occasion: safeOccasion,
        placement: safePlacement,
        variationSeed: safeSeed,
      });
      return jsonResponse({
        imageUrl: rendered.imageUrl,
        providerUsed: 'cloudflare',
        modelUsed: rendered.modelUsed,
      });
    }

    const apiKey = getGeminiApiKey(env);
    const strictPrompt = buildStrictImagePrompt({
      vase: analysis.vase,
      flowers: analysis.flowers,
      plan,
      occasion: safeOccasion,
      placement: safePlacement,
      variationSeed: safeSeed,
    });

    const parts: GeminiRestPart[] = [];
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

    flowerImages.forEach((f, idx) => {
      const flowerInfo = analysis.flowers.find((af) => af.id === f.id) ?? analysis.flowers[idx];
      const placementInfo =
        plan.placements.find((pl) => pl.flowerId === f.id) ?? plan.placements[idx];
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

    const response = await callGeminiWithFallback({
      apiKey,
      models: IMAGE_EDIT_MODEL_CHAIN,
      parts,
      generationConfig: {
        responseModalities: ['IMAGE'],
        imageConfig: { aspectRatio: '3:4' },
      },
    });

    const firstImg = response.inlineImages[0];
    if (!firstImg) {
      return jsonResponse(
        {
          error: 'Mô hình chưa trả về hình ảnh trong lượt này. Bạn hãy nhấn "Tạo lại" để thử lại nhé.',
          code: 'GENERATION_FAILED',
        },
        502
      );
    }

    return jsonResponse({
      imageUrl: `data:${firstImg.mimeType};base64,${firstImg.data}`,
      providerUsed: 'gemini',
    });
  } catch (error) {
    const customErr = error as Error & {
      statusCode?: number;
      code?: string;
      isCloudflareError?: boolean;
    };
    if (
      customErr?.isCloudflareError ||
      customErr?.code === 'CLOUDFLARE_NOT_CONFIGURED' ||
      customErr?.code === 'CLOUDFLARE_AUTH_ERROR'
    ) {
      return jsonResponse(
        {
          error: customErr.message,
          code: customErr.code || 'GENERATION_FAILED',
        },
        customErr.statusCode || 500
      );
    }
    const classified = classifyGeminiError(error, true);
    return jsonResponse({ error: classified.message, code: classified.code }, classified.status);
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/image-provider' && request.method === 'GET') {
      const cf = getCloudflareConfig(env);
      const geminiConfigured = Boolean(
        env.GEMINI_API_KEY &&
          env.GEMINI_API_KEY.trim().length > 0 &&
          env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      );
      return jsonResponse({
        cloudflareConfigured: cf.configured,
        cloudflareModel: cf.effectiveModel,
        defaultProvider: cf.configured ? 'cloudflare' : 'gemini',
        geminiConfigured,
      });
    }

    if (url.pathname === '/api/analyze' && request.method === 'POST') {
      return handleAnalyze(request, env);
    }

    if (url.pathname === '/api/plan-and-guide' && request.method === 'POST') {
      return handlePlanAndGuide(request, env);
    }

    if (url.pathname === '/api/render-image' && request.method === 'POST') {
      return handleRenderImage(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'API endpoint không tồn tại.' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
